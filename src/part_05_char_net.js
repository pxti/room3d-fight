/* ================= CHARACTER MODELS + ONLINE MULTIPLAYER (PeerJS / WebRTC) ================= */

/* ---------- stylised humanoid (about 1.75 m tall, origin at the feet, faces -z) ----------
   Geometry is sculpted once into merged BufferGeometries per rig part / material role (CH_GEO),
   materials are shared per look colour set (CH_MAT), so every makeCharacter() call only builds
   Groups + thin Mesh wrappers around cached geometry/material. Rig pivots (pelvis, torso, head,
   neck, legL/legR, kneeL/kneeR, armL/armR, forearmL/forearmR, handL/handR) keep their original
   local positions and rotation axes so poseCharacter() / POSE_CLIPS read identically. */
function capsule(r, len, m, x, y, z, o = {}) {
  return mesh(new THREE.CapsuleGeometry(r, len, o.cap || 6, o.seg || 12), m, x, y, z, o);
}
function loftGeo(rings, seg) {
  /* rings = [y, rx, rz, zOff, xOff] ordered top -> bottom; outward-facing winding */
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
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function loftMesh(rings, seg, m, x, y, z, o = {}) { return mesh(loftGeo(rings, seg), m, x, y, z, o); }

/* ---------- head: sculpted ellipsoid with eye sockets, brow ridge, cheekbones, jaw taper ---------- */
const HEAD_RX = 0.0975, HEAD_RY = 0.1155, HEAD_RZ = 0.1049, HEAD_CY = 0.024;
/* face shape presets: sx/sy width,height; jaw width, chin taper/point, cheekbone width, brow strength, socket depth */
const FACE_SHAPE_CFG = {
  oval:   { sx: 1.00, sy: 1.00, jaw: 0.34, chin: 0.58, cheek: 1.00, brow: 1.00, socket: 1.00, chinLen: 0.0 },
  round:  { sx: 1.07, sy: 0.94, jaw: 0.24, chin: 0.44, cheek: 1.12, brow: 0.82, socket: 0.88, chinLen: -0.02 },
  square: { sx: 1.04, sy: 0.98, jaw: 0.12, chin: 0.34, cheek: 1.04, brow: 1.28, socket: 1.08, chinLen: 0.02 },
  long:   { sx: 0.91, sy: 1.11, jaw: 0.30, chin: 0.56, cheek: 0.96, brow: 1.05, socket: 1.05, chinLen: 0.03 },
  heart:  { sx: 1.03, sy: 0.99, jaw: 0.46, chin: 0.74, cheek: 1.14, brow: 0.92, socket: 0.92, chinLen: -0.01 }
};
function sculptHeadGeo(shape) {
  const C = FACE_SHAPE_CFG[shape] || FACE_SHAPE_CFG.oval;
  const g = new THREE.SphereGeometry(0.106, 28, 20);
  const p = g.attributes.position;
  const clamp01 = v => v < 0 ? 0 : (v > 1 ? 1 : v);
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
    const ux = vx / 0.106, uy = vy / 0.106, uz = vz / 0.106;
    let X = vx * 0.92 * C.sx, Y = vy * 1.09 * C.sy, Z = vz * 0.99 * C.sx;
    /* forehead / temple contour */
    if (uy > 0.22) { const tk = clamp01((uy - 0.22) / 0.78); X *= 1 - 0.05 * tk * tk; }
    /* jawline & chin taper (face-shape specific) */
    if (uy < -0.05) {
      const jk = clamp01((-0.05 - uy) / 0.95);
      X *= 1 - C.jaw * Math.pow(jk, 1.35);
      const cw = 1 - Math.min(1, Math.abs(ux) / C.chin);
      if (uz < 0) Z -= 0.015 * jk * jk * cw + C.chinLen * jk * 0.22;
      else if (uz > 0) Z *= 1 - 0.24 * jk;
    }
    if (uz > 0 && uy < -0.2) Z *= 0.965;
    /* facial features only on the front hemisphere */
    if (uz < 0.42) {
      const front = clamp01((0.42 - uz) / 0.82);
      /* eye sockets (left + right) pushed inward */
      const dxL = (ux - 0.405) / 0.175, dxR = (ux + 0.405) / 0.175, dyE = (uy + 0.043) / 0.115;
      const sock = Math.exp(-(dxL * dxL + dyE * dyE)) + Math.exp(-(dxR * dxR + dyE * dyE));
      if (uz < 0) Z += 0.0054 * sock * front * C.socket;
      /* brow ridge */
      const gB = Math.exp(-Math.pow((uy - 0.11) / 0.075, 2)) * Math.exp(-Math.pow((Math.abs(ux) - 0.32) / 0.26, 2));
      Z -= 0.0042 * gB * front * C.brow;
      /* cheekbones */
      const gC = Math.exp(-Math.pow((uy + 0.26) / 0.14, 2)) * Math.exp(-Math.pow((Math.abs(ux) - 0.56) / 0.22, 2));
      Z -= 0.0034 * gC * front * C.cheek;
      /* cheek hollow */
      const gH = Math.exp(-Math.pow((uy + 0.42) / 0.15, 2)) * Math.exp(-Math.pow((Math.abs(ux) - 0.50) / 0.16, 2));
      Z += 0.0013 * gH * front;
      /* muzzle / mouth area */
      const gM = Math.exp(-Math.pow((uy + 0.42) / 0.11, 2)) * Math.exp(-Math.pow(ux / 0.30, 2));
      Z -= 0.0032 * gM * front;
      /* chin boss */
      const gCh = Math.exp(-Math.pow((uy + 0.76) / 0.10, 2)) * Math.exp(-Math.pow(ux / 0.24, 2));
      Z -= 0.0030 * gCh * front;
      /* philtrum groove */
      const gPh = Math.exp(-Math.pow((uy + 0.35) / 0.05, 2)) * Math.exp(-Math.pow(ux / 0.06, 2));
      Z += 0.0008 * gPh * front;
    }
    p.setXYZ(i, X, Y, Z);
  }
  g.computeVertexNormals();
  return g;
}
function headSurfZ(x, y) {
  const nx = x / HEAD_RX, ny = (y - HEAD_CY) / HEAD_RY;
  return -HEAD_RZ * Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
}
function faceOri(x, y) {
  const nx = x / HEAD_RX, ny = (y - HEAD_CY) / HEAD_RY, q = Math.max(0.002, 1 - nx * nx - ny * ny);
  const z = -HEAD_RZ * Math.sqrt(q);
  const Nx = x / (HEAD_RX * HEAD_RX), Ny = (y - HEAD_CY) / (HEAD_RY * HEAD_RY), Nz = z / (HEAD_RZ * HEAD_RZ);
  return { z, ry: Math.atan2(-Nx, -Nz), rx: Math.atan2(Ny, -Nz) };
}

/* ---------- geometry helpers (no scene objects, build-time only) ---------- */
const _chE = new THREE.Euler(), _chQ = new THREE.Quaternion(), _chM = new THREE.Matrix4();
const _chP = new THREE.Vector3(), _chV = new THREE.Vector3(), _chUp = new THREE.Vector3(0, 1, 0), _chDir = new THREE.Vector3();
function xf(geo, x, y, z, o = {}) {
  _chE.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ');
  _chQ.setFromEuler(_chE);
  const s = o.sc;
  _chV.set(s ? s[0] : 1, s ? s[1] : 1, s ? s[2] : 1);
  _chM.compose(_chP.set(x, y, z), _chQ, _chV);
  geo.applyMatrix4(_chM);
  return geo;
}
const gBox = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const gSph = (r, ws, hs) => new THREE.SphereGeometry(r, ws || 12, hs || 8);
const gCyl = (rt, rb, h, seg, open) => new THREE.CylinderGeometry(rt, rb, h, seg || 10, 1, !!open);
const gCap = (r, len, cap, seg) => new THREE.CapsuleGeometry(r, len, cap || 4, seg || 8);
const gTor = (R, r, rs, ts, arc) => new THREE.TorusGeometry(R, r, rs || 6, ts || 16, arc === undefined ? Math.PI * 2 : arc);
const gLathe = (pts, seg) => new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), seg || 14);
function gRbox(w, h, d, r) {
  r = Math.max(0.001, Math.min(r, w / 2 - 0.002, d / 2 - 0.002, h / 2 - 0.002));
  const b = Math.min(r * 0.55, h * 0.33);
  const sw = w - 2 * b, sd = d - 2 * b, sr = Math.max(0.002, r - b);
  const hw = sw / 2 - sr, hd = sd / 2 - sr;
  const sh = new THREE.Shape();
  sh.moveTo(-hw, -sd / 2); sh.lineTo(hw, -sd / 2);
  sh.absarc(hw, -hd, sr, -Math.PI / 2, 0, false); sh.lineTo(sw / 2, hd);
  sh.absarc(hw, hd, sr, 0, Math.PI / 2, false); sh.lineTo(-hw, sd / 2);
  sh.absarc(-hw, hd, sr, Math.PI / 2, Math.PI, false); sh.lineTo(-sw / 2, -hd);
  sh.absarc(-hw, -hd, sr, Math.PI, Math.PI * 1.5, false);
  const g = new THREE.ExtrudeGeometry(sh, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 2, steps: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, -(h / 2 - b), 0);
  return g;
}
/* bevelled side profile extruded across the shoe width: pts are [z, y] pairs (CCW in -z/y space) */
function gExtrudeSide(ptsZY, width, bevel, bt, bseg) {
  const sh = new THREE.Shape();
  sh.moveTo(-ptsZY[0][0], ptsZY[0][1]);
  for (let i = 1; i < ptsZY.length; i++) sh.lineTo(-ptsZY[i][0], ptsZY[i][1]);
  sh.closePath();
  const depth = Math.max(0.004, width - 2 * bt);
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bt, bevelSize: bevel, bevelSegments: bseg || 2, curveSegments: 4, steps: 1 });
  g.rotateY(Math.PI / 2); g.translate(-(depth / 2), 0, 0);
  return g;
}
function mergeGeos(list) {
  let n = 0; const parts = [];
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (g !== g0) g0.dispose();
    parts.push(g); n += g.attributes.position.count;
  }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o3 = 0, o2 = 0;
  for (const g of parts) {
    const a = g.attributes.position, b = g.attributes.normal, c = g.attributes.uv;
    pos.set(a.array.subarray ? a.array : a.array, o3);
    nor.set(b.array, o3); uv.set(c.array, o2);
    o3 += a.count * 3; o2 += a.count * 2;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.userData.shared = true;
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}
function gbag() {
  const buckets = {};
  const api = {
    put(role, geo) { (buckets[role] || (buckets[role] = [])).push(geo); return api; },
    at(role, geo, x, y, z, o) { return api.put(role, xf(geo, x, y, z, o || {})); },
    build() { const out = {}; for (const k in buckets) out[k] = mergeGeos(buckets[k]); return out; }
  };
  return api;
}
/* capsule/cylinder aligned between two points (drawstrings, glasses temples) */
function segAt(bag, role, r, p1, p2, capR) {
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1], dz = p2[2] - p1[2];
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (len < 1e-4) return;
  const g = gCyl(capR || r, r, len, 5);
  _chQ.setFromUnitVectors(_chUp, _chDir.set(dx / len, dy / len, dz / len));
  _chM.compose(_chP.set((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2), _chQ, _chV.set(1, 1, 1));
  g.applyMatrix4(_chM);
  bag.put(role, g);
}

/* ---------- module-level caches: geometry kit (built once) + shared materials per look colours ---------- */
const CH_GEO = { kit: null };
const CH_MAT = new Map();
const CH_ROLES = ['skin', 'skinDk', 'skinHi', 'shirt', 'shirtDk', 'cuff', 'pants', 'pantsDk', 'shoes', 'sole', 'sock', 'hair', 'hairHi', 'dark', 'white', 'iris', 'lip', 'lipDk', 'frame', 'lens', 'buckle', 'hpBand', 'hpTrim', 'stubble', 'shade', 'bandana', 'hat'];
const CH_MKEYS = CH_ROLES.map(r => 'm' + r[0].toUpperCase() + r.slice(1));

function chPhysMat(o) {
  const q = Object.assign({}, o);
  if (q.envMapIntensity === undefined) q.envMapIntensity = (q.metalness || 0) > 0.5 ? 1.25 : 0.6;
  if (q.roughness === undefined) q.roughness = 0.3;
  return new THREE.MeshPhysicalMaterial(q);
}
/* ---------- character surface micro-textures (procedural, built once; linear bump + skin map) ---------- */
function chTex(size, draw, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  draw(g, size, size);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.LinearEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.anisotropy = MAX_ANISO;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
// 2/2 twill weave (shirting / cotton): diagonal ribs + staggered warp threads
const chTwillBump = chTex(128, (g, s) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 4) for (let x = 0; x < s; x += 4) {
    const d = Math.floor((((x - y) / 4) % 4 + 4) % 4);
    const hi = d === 0 || d === 1 ? 208 : 94;
    const px = (x + (((y / 4) & 1) ? 2 : 0)) % s;
    g.fillStyle = 'rgb(' + hi + ',' + hi + ',' + hi + ')'; g.fillRect(px, y, 3, 3);
    g.fillStyle = 'rgba(30,30,30,.38)'; g.fillRect(px, y + 3, 3, 1);
  }
  for (let k = 0; k < 220; k++) {
    const v = rr(0, 1) > 0.5 ? 255 : 0;
    g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',.06)';
    g.fillRect(rr(0, s), rr(0, s), rr(2, 7), 1);
  }
}, 20);
// denim / trouser twill: steeper diagonal ribs, coarser grain
const chDenimBump = chTex(128, (g, s) => {
  g.fillStyle = '#7c7c7c'; g.fillRect(0, 0, s, s);
  for (let i = -s; i < s; i += 5) {
    g.strokeStyle = 'rgba(215,215,215,.85)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + s, s); g.stroke();
    g.strokeStyle = 'rgba(30,30,30,.65)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(i + 2.5, 0); g.lineTo(i + s + 2.5, s); g.stroke();
  }
  for (let k = 0; k < 260; k++) {
    const v = rr(0, 1) > 0.5 ? 255 : 0;
    g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',.07)';
    g.fillRect(rr(0, s), rr(0, s), 1, rr(2, 9));
  }
}, 22);
// rib-knit / jersey (cuffs, socks, headband): vertical wales + interlocking loops
const chKnitBump = chTex(128, (g, s) => {
  g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, s, s);
  for (let x = 0; x < s; x += 6) {
    const gr = g.createLinearGradient(x, 0, x + 6, 0);
    gr.addColorStop(0, '#4e4e4e'); gr.addColorStop(0.45, '#d6d6d6'); gr.addColorStop(1, '#565656');
    g.fillStyle = gr; g.fillRect(x, 0, 6, s);
  }
  for (let y = 0; y < s; y += 8) for (let x = 0; x < s; x += 6) {
    g.fillStyle = 'rgba(25,25,25,.4)'; g.beginPath(); g.ellipse(x + 3, y + 4, 2.2, 1.2, 0, 0, 6.2832); g.fill();
  }
}, 16);
// hair: directional strand grooves
const chHairBump = chTex(128, (g, s) => {
  g.fillStyle = '#7f7f7f'; g.fillRect(0, 0, s, s);
  for (let k = 0; k < 150; k++) {
    const x = rr(0, s), y0 = rr(0, s), l = rr(20, 70);
    const v = rr(0, 1) > 0.5 ? '235,235,235' : '20,20,20';
    g.strokeStyle = 'rgba(' + v + ',' + rr(0.18, 0.55).toFixed(2) + ')';
    g.lineWidth = rr(0.8, 2.4); g.beginPath(); g.moveTo(x, y0);
    g.quadraticCurveTo(x + rr(-5, 5), y0 + l * 0.5, x + rr(-4, 4), y0 + l); g.stroke();
  }
}, 4);
// skin: pore / fine-cell bump + soft tonal map so skin reads matte instead of plastic
const chSkinBump = chTex(128, (g, s) => {
  g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, s, s);
  for (let k = 0; k < 1400; k++) {
    g.fillStyle = rr(0, 1) > 0.5 ? 'rgba(215,215,215,.30)' : 'rgba(45,45,45,.28)';
    g.beginPath(); g.arc(rr(0, s), rr(0, s), rr(0.6, 1.8), 0, 6.2832); g.fill();
  }
}, 7);
const chSkinMap = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#f7f3f0'; g.fillRect(0, 0, 128, 128);          // near-white: material colour drives the hue
  for (let k = 0; k < 900; k++) {
    const warm = rr(0, 1) > 0.5;
    g.fillStyle = warm ? 'rgba(255,224,208,' + rr(0.10, 0.26).toFixed(2) + ')' : 'rgba(196,160,150,' + rr(0.05, 0.14).toFixed(2) + ')';
    g.beginPath(); g.ellipse(rr(0, 128), rr(0, 128), rr(2, 9), rr(1.5, 6), rr(0, 3), 0, 6.2832); g.fill();
  }
  for (let k = 0; k < 40; k++) {
    g.fillStyle = 'rgba(170,120,100,' + rr(0.05, 0.13).toFixed(2) + ')';
    g.beginPath(); g.arc(rr(0, 128), rr(0, 128), rr(0.8, 2.2), 0, 6.2832); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  t.anisotropy = MAX_ANISO;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
})();
/* ---------- outfit pattern maps (multiplicative greyscale canvas textures, cached per pattern) ---------- */
const CH_PAT_MAPS = {};
function chPatternMap(pattern) {
  if (!pattern || pattern === 'solid') return null;
  if (CH_PAT_MAPS[pattern] !== undefined) return CH_PAT_MAPS[pattern];
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
  if (pattern === 'stripes') {
    for (let y = 0; y < 128; y += 24) { g.fillStyle = 'rgba(44,46,60,.72)'; g.fillRect(0, y, 128, 10); }
  } else if (pattern === 'hoops') {
    for (let y = 0; y < 128; y += 16) { g.fillStyle = 'rgba(60,60,72,.55)'; g.fillRect(0, y, 128, 4); }
  } else if (pattern === 'plaid') {
    for (let x = 0; x < 128; x += 32) { g.fillStyle = 'rgba(40,40,54,.42)'; g.fillRect(x, 0, 12, 128); }
    for (let y = 0; y < 128; y += 32) { g.fillStyle = 'rgba(40,40,54,.42)'; g.fillRect(0, y, 128, 12); }
    for (let x = 16; x < 128; x += 32) { g.fillStyle = 'rgba(210,210,220,.35)'; g.fillRect(x, 0, 3, 128); }
    for (let y = 16; y < 128; y += 32) { g.fillStyle = 'rgba(210,210,220,.35)'; g.fillRect(0, y, 128, 3); }
  } else if (pattern === 'camo') {
    const cols = ['rgba(58,66,48,.72)', 'rgba(96,92,70,.62)', 'rgba(34,38,36,.66)', 'rgba(128,124,94,.5)'];
    for (let k = 0; k < 46; k++) {
      g.fillStyle = cols[k & 3];
      const x = rr(0, 128), y = rr(0, 128), rx = rr(7, 19), ry = rr(5, 12), rot = rr(0, 3.14);
      for (let ox = -128; ox <= 128; ox += 128) for (let oy = -128; oy <= 128; oy += 128) {
        g.beginPath(); g.ellipse(x + ox, y + oy, rx, ry, rot, 0, 6.2832); g.fill();
      }
    }
  } else if (pattern === 'graphic') {
    g.fillStyle = 'rgba(235,235,240,.88)'; g.fillRect(0, 54, 128, 10);
    for (const cx of [32, 96]) {
      g.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k & 1 ? 7 : 16; const px = cx + Math.cos(a) * r, py = 40 + Math.sin(a) * r; if (k === 0) g.moveTo(px, py); else g.lineTo(px, py); }
      g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(35,36,48,.55)'; g.fillRect(0, 96, 128, 7);
  }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1);
  t.anisotropy = MAX_ANISO;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  CH_PAT_MAPS[pattern] = t;
  return t;
}

/* ---------- procedural face kit: sculpted skull per face shape + swappable eye / brow / mouth / beard / glasses / hat /
   accessory geometry sets built parametrically for both the procedural head and the CC0 hero head ---------- */
const FACE_PROC = { rx: HEAD_RX, ry: HEAD_RY, rz: HEAD_RZ, cy: HEAD_CY, cz: 0, eyeX: 0.0395, eyeY: 0.019, browY: 0.0505, mouthY: -0.0505, noseY: -0.014, earX: 0.0945, earY: -0.004 };
/* hero numbers are relative to the CC0 head BONE origin (world 0,1.5635,-0.0424); head centre is ~0,1.6375,-0.0555 */
const FACE_HERO = { rx: 0.106, ry: 0.152, rz: 0.116, cy: 0.086, cz: -0.0131, eyeX: 0.0455, eyeY: 0.108, browY: 0.1335, mouthY: 0.0445, noseY: 0.073, earX: 0.103, earY: 0.090 };
function chBuildFaceGeo(F) {
  const S = F.rx / HEAD_RX;
  const surfAt = (x, y) => {
    const nx = x / F.rx, ny = (y - F.cy) / F.ry;
    const q = Math.max(0.0025, 1 - nx * nx - ny * ny);
    const z = F.cz - F.rz * Math.sqrt(q);
    const Nx = x / (F.rx * F.rx), Ny = (y - F.cy) / (F.ry * F.ry), Nz = (z - F.cz) / (F.rz * F.rz);
    return { z, ry: Math.atan2(-Nx, -Nz), rx: Math.atan2(Ny, -Nz) };
  };
  const fp = (b, role, geo, x, y, dz, o) => { const q = surfAt(x, y); return b.at(role, geo, x, y, q.z + dz, Object.assign({ ry: q.ry, rx: q.rx }, o || {})); };
  const out = { base: {}, eyes: {}, brows: {}, mouth: {}, beards: {}, glasses: {}, hats: {}, acc: {} };

  /* ----- skull + ears + nose + cheek/chin contours (one skin/shade/highlight bag per face shape) ----- */
  for (const shape of Object.keys(FACE_SHAPE_CFG)) {
    const b = gbag();
    b.at('skin', sculptHeadGeo(shape), 0, F.cy, F.cz);
    for (const sx of [-1, 1]) {
      const ex = sx * F.earX * S, ey = F.earY;
      b.at('skin', gSph(0.026 * S, 10, 8), ex, ey, F.cz + F.rz * 0.07, { sc: [0.36, 1.04, 0.64], ry: -sx * 0.24 });
      b.at('skinDk', gSph(0.014 * S, 8, 6), ex + sx * 0.006 * S, ey + 0.001, F.cz + F.rz * 0.04, { sc: [0.28, 0.66, 0.44], ry: -sx * 0.24 });
      b.at('skinHi', gSph(0.008 * S, 6, 5), ex - sx * 0.003 * S, ey + 0.013 * S, F.cz + F.rz * 0.065, { sc: [0.34, 0.62, 0.50] });
      b.at('skin', gSph(0.009 * S, 6, 5), ex, ey - 0.022 * S, F.cz + F.rz * 0.075, { sc: [0.62, 0.78, 0.58] });
      /* cheekbone + cheek hollow shading, jaw contour */
      const cbx = sx * 0.050 * S, cby = F.eyeY - 0.022 * S;
      fp(b, 'skinHi', gSph(1, 8, 5), cbx, cby, 0.0008, { sc: [0.018 * S, 0.010 * S, 0.0045 * S], rz: sx * 0.28 });
      fp(b, 'skinDk', gSph(1, 8, 5), sx * 0.048 * S, F.mouthY + 0.006 * S, 0.0006, { sc: [0.014 * S, 0.018 * S, 0.0038 * S], rz: sx * 0.42 });
      fp(b, 'skinDk', gSph(1, 8, 5), sx * 0.031 * S, F.mouthY - 0.016 * S, 0.0004, { sc: [0.024 * S, 0.017 * S, 0.0040 * S], rz: sx * 0.38 });
    }
    /* nose: bridge ridge, tip, alar wings, nostrils, highlight */
    const nTop = F.eyeY + 0.001, nTip = F.noseY, nMid = (nTop + nTip) * 0.5;
    const nb = surfAt(0, nMid).z, nt = surfAt(0, nTip).z;
    b.at('skin', gSph(1, 8, 6), 0, nMid, nb - 0.0022 * S, { sc: [0.0074 * S, Math.max(0.012, (nTop - nTip) * 0.62), 0.0080 * S], rx: -0.24 });
    b.at('skin', gSph(1, 8, 6), 0, nTip + 0.008 * S, nt - 0.0038 * S, { sc: [0.0084 * S, 0.014 * S, 0.0086 * S], rx: -0.30 });
    b.at('skin', gSph(1, 10, 7), 0, nTip, nt - 0.0056 * S, { sc: [0.0105 * S, 0.0098 * S, 0.0092 * S] });
    b.at('skinHi', gSph(1, 6, 5), 0, nTip + 0.002 * S, nt - 0.0118 * S, { sc: [0.0042 * S, 0.0046 * S, 0.0032 * S] });
    const col = surfAt(0, nMid).z;
    for (const sx of [-1, 1]) {
      b.at('skin', gSph(0.0086 * S, 8, 6), sx * 0.0106 * S, nTip - 0.004 * S, nt - 0.0038 * S, { sc: [0.86, 0.78, 0.86] });
      b.at('skinDk', gSph(0.0038 * S, 6, 4), sx * 0.0080 * S, nTip - 0.0075 * S, nt - 0.0072 * S, { sc: [0.92, 0.46, 0.55] });
      /* nasolabial fold */
      fp(b, 'skinDk', gSph(1, 6, 4), sx * 0.019 * S, F.mouthY + 0.022 * S, 0.0004, { sc: [0.0036 * S, 0.016 * S, 0.0028 * S], rz: sx * 0.30 });
    }
    fp(b, 'skinHi', gSph(1, 8, 5), 0, F.mouthY - 0.024 * S, 0.0008, { sc: [0.016 * S, 0.010 * S, 0.0042 * S] }); // chin highlight
    out.base[shape] = b.build();
  }

  /* ----- eyes: layered sclera / limbal ring / iris / pupil / twin highlights / lids / lashes / crease ----- */
  const EYE_CFG = {
    round: { w: 0.0182, h: 0.0112, tilt: 0.015, iris: 0.0094 },
    almond: { w: 0.0192, h: 0.0098, tilt: 0.12, iris: 0.0090 },
    narrow: { w: 0.0190, h: 0.0076, tilt: 0.07, iris: 0.0080 },
    wide: { w: 0.0188, h: 0.0130, tilt: 0.03, iris: 0.0098 }
  };
  for (const shape of Object.keys(EYE_CFG)) {
    const C = EYE_CFG[shape], b = gbag();
    const ew = C.w * S, eh = C.h * S, ir = C.iris * S;
    for (const sx of [-1, 1]) {
      const ex = sx * F.eyeX, ey = F.eyeY;
      const q = surfAt(ex, ey), rz = sx * C.tilt;
      const ori = { ry: q.ry, rx: q.rx, rz };
      /* eyeball layers stacked slightly forward so iris/pupil/highlights always read clearly */
      b.at('white', gSph(1, 14, 10), ex, ey, q.z + 0.0028 * S, { sc: [ew, eh, 0.0042 * S], ry: q.ry, rx: q.rx, rz });
      b.at('dark', gSph(1, 12, 8), ex, ey, q.z + 0.0001 * S, { sc: [ir * 1.15, ir * 1.15, 0.0031 * S], ry: q.ry, rx: q.rx });
      b.at('iris', gSph(1, 12, 8), ex, ey, q.z - 0.0005 * S, { sc: [ir, ir, 0.0033 * S], ry: q.ry, rx: q.rx });
      b.at('dark', gSph(1, 10, 6), ex, ey, q.z - 0.0017 * S, { sc: [ir * 0.52, ir * 0.52, 0.0027 * S], ry: q.ry, rx: q.rx });
      /* catch-lights (window + fill) */
      b.at('white', gSph(1, 8, 6), ex - sx * 0.0026 * S, ey + 0.0026 * S, q.z - 0.0034 * S, { sc: [0.0029 * S, 0.0027 * S, 0.0016 * S] });
      b.at('white', gSph(1, 6, 4), ex + sx * 0.0029 * S, ey - 0.0022 * S, q.z - 0.0031 * S, { sc: [0.0014 * S, 0.0013 * S, 0.0012 * S] });
      /* upper lid, lash line, outer wing, lower lid, crease, brow-bone shadow */
      fp(b, 'skinDk', gSph(1, 8, 5), ex, ey + eh * 1.02, -0.0008 * S, { sc: [ew * 1.14, eh * 0.46, 0.0040 * S], rz: rz * 1.1 });
      fp(b, 'dark', gSph(1, 8, 4), ex, ey + eh * 0.90, -0.0022 * S, { sc: [ew * 1.06, 0.0016 * S, 0.0022 * S], rz: rz * 1.1 });
      fp(b, 'dark', gSph(1, 6, 4), ex + sx * ew * 0.98, ey + eh * 0.95, -0.0018 * S, { sc: [0.0052 * S, 0.0012 * S, 0.0017 * S], rz: sx * 0.42 });
      fp(b, 'skinDk', gSph(1, 8, 4), ex, ey - eh * 0.98, -0.0004 * S, { sc: [ew * 0.96, 0.0017 * S, 0.0034 * S], rz: rz * 0.7 });
      fp(b, 'skinDk', gSph(1, 8, 4), ex, ey + eh * 1.58, 0.0006 * S, { sc: [ew * 1.04, 0.0020 * S, 0.0030 * S], rz: rz * 0.8 });
      fp(b, 'skinHi', gSph(1, 8, 4), ex, ey - eh * 1.55, -0.0002 * S, { sc: [ew * 0.82, 0.0024 * S, 0.0028 * S], rz: rz * 0.5 });
    }
    out.eyes[shape] = b.build();
  }

  /* ----- eyebrows (hair-coloured): natural / thick / thin / arched / angry ----- */
  for (const style of BROW_STYLES) {
    const b = gbag();
    const thick = style === 'thick' ? 1.42 : style === 'thin' ? 0.68 : 1.0;
    const arch = style === 'arched' ? 0.0078 : style === 'angry' ? 0.0022 : 0.0048;
    const angry = style === 'angry' ? 0.0070 : 0;
    for (const sx of [-1, 1]) {
      const ex = sx * F.eyeX;
      const segs = [
        [-0.0118, -0.0028 - angry * 0.35, 0.0102, 0.70],
        [-0.0020, 0.0005 + angry * 0.15, 0.0110, 1.05],
        [0.0086, 0.0030 + (style === 'arched' ? 0.0018 : 0), 0.0102, 0.78]
      ];
      for (let i = 0; i < segs.length; i++) {
        const sg = segs[i];
        const x = ex + sx * sg[0] * S, y = F.browY + sg[1] * S;
        let ang = sx * (-0.10 + i * 0.15 + (angry ? 0.22 : 0));
        if (style === 'natural') ang += sx * 0.04;
        fp(b, 'hair', gSph(1, 8, 5), x, y, -0.0018 * S, { sc: [sg[2] * S, 0.0042 * S * thick * sg[3], 0.0052 * S], rz: ang });
      }
    }
    out.brows[style] = b.build();
  }

  /* ----- mouths / expressions: neutral / smile / grin / serious ----- */
  for (const expr of EXPRESSIONS) {
    const b = gbag();
    const my = F.mouthY, mw = S;
    const smile = expr === 'smile' ? 1 : expr === 'grin' ? 1.25 : expr === 'serious' ? -0.55 : 0.12;
    const open = expr === 'grin' ? 1 : 0;
    const wide = expr === 'grin' ? 1.14 : expr === 'serious' ? 0.92 : 1.0;
    if (open) {
      fp(b, 'dark', gSph(1, 12, 6), 0, my - 0.0012 * mw, -0.0018 * mw, { sc: [0.0150 * mw * wide, 0.0052 * mw, 0.0032 * mw] });
      fp(b, 'white', gSph(1, 10, 5), 0, my + 0.0006 * mw, -0.0030 * mw, { sc: [0.0130 * mw * wide, 0.0024 * mw, 0.0022 * mw] });
    }
    /* upper lip: cupid's bow lobes + centre dip */
    fp(b, 'lip', gSph(1, 8, 5), -0.0062 * mw * wide, my + 0.0026 * mw, -0.0010 * mw, { sc: [0.0094 * mw * wide, 0.0034 * mw, 0.0038 * mw], rz: 0.16 });
    fp(b, 'lip', gSph(1, 8, 5), 0.0062 * mw * wide, my + 0.0026 * mw, -0.0010 * mw, { sc: [0.0094 * mw * wide, 0.0034 * mw, 0.0038 * mw], rz: -0.16 });
    fp(b, 'lip', gSph(1, 8, 4), 0, my + 0.0032 * mw, -0.0012 * mw, { sc: [0.0064 * mw, 0.0028 * mw, 0.0034 * mw] });
    /* lower lip: full centre + softer sides */
    fp(b, 'lip', gSph(1, 10, 6), 0, my - 0.0042 * mw - open * 0.0016 * mw, -0.0016 * mw, { sc: [0.0148 * mw * wide, 0.0050 * mw, 0.0042 * mw] });
    for (const sx of [-1, 1]) {
      fp(b, 'lip', gSph(1, 8, 4), sx * 0.0112 * mw * wide, my - 0.0030 * mw - open * 0.0010 * mw, -0.0010 * mw, { sc: [0.0074 * mw, 0.0040 * mw, 0.0036 * mw], rz: -sx * 0.24 });
      /* mouth corners + dimples */
      const cx = sx * (0.0168 * wide + Math.abs(smile) * 0.0018) * mw;
      const cy = my - 0.0006 * mw + smile * 0.0042 * mw;
      fp(b, 'lipDk', gSph(1, 6, 4), cx, cy, -0.0014 * mw, { sc: [0.0032 * mw, 0.0020 * mw, 0.0030 * mw], rz: sx * smile * 0.35 });
      fp(b, 'skinDk', gSph(1, 6, 4), cx + sx * 0.0024 * mw, cy + 0.0002 * mw, 0.0002 * mw, { sc: [0.0030 * mw, 0.0042 * mw, 0.0030 * mw] });
    }
    /* mouth line + lower-lip shadow */
    fp(b, 'lipDk', gSph(1, 10, 4), 0, my - 0.0006 * mw, -0.0024 * mw, { sc: [0.0168 * mw * wide, 0.0013 * mw, 0.0030 * mw] });
    fp(b, 'skinDk', gSph(1, 8, 4), 0, my - 0.0112 * mw, 0.0004 * mw, { sc: [0.0110 * mw, 0.0016 * mw, 0.0030 * mw] });
    out.mouth[expr] = b.build();
  }

  /* ----- facial hair: none / stubble / goatee / moustache / full ----- */
  const beardBag = (style) => {
    const b = gbag();
    if (style === 'none') return b.build();
    const addPatch = (role, x, y, sc, dz, rz) => {
      const zr = sc[2] * S * 1.5;
      return fp(b, role, gSph(1, 8, 6), x * S, y, dz - zr * 0.80, { sc: [sc[0] * S, sc[1] * S, zr], rz: rz || 0 });
    };
    if (style === 'stubble') {
      for (const sx of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          const t = k / 3;
          addPatch('stubble', sx * (0.020 + t * 0.046), F.mouthY + 0.004 - t * 0.008, [0.013, 0.017, 0.003], 0.0002, sx * (0.35 - t * 0.55));
        }
        addPatch('stubble', sx * 0.008, F.mouthY - 0.026, [0.015, 0.014, 0.003], 0.0001, sx * 0.2);
        addPatch('stubble', sx * 0.013, F.mouthY + 0.009, [0.009, 0.004, 0.003], -0.0002, -sx * 0.16);
      }
      addPatch('stubble', 0, F.mouthY - 0.030, [0.019, 0.013, 0.003], 0.0001, 0);
      addPatch('stubble', 0, F.mouthY - 0.014, [0.008, 0.010, 0.003], 0.0001, 0);
    } else if (style === 'goatee') {
      fp(b, 'hair', gSph(1, 10, 7), 0, F.mouthY - 0.025 * S, -0.0035 * S, { sc: [0.019 * S, 0.016 * S, 0.009 * S] });
      fp(b, 'hairHi', gSph(1, 8, 5), 0, F.mouthY - 0.029 * S, -0.0085 * S, { sc: [0.011 * S, 0.010 * S, 0.005 * S] });
      fp(b, 'hair', gSph(1, 8, 5), 0, F.mouthY - 0.0125 * S, -0.0018 * S, { sc: [0.007 * S, 0.008 * S, 0.005 * S] });
      for (const sx of [-1, 1]) {
        fp(b, 'hair', gSph(1, 8, 5), sx * 0.0115 * S, F.mouthY + 0.0095 * S, -0.0012 * S, { sc: [0.009 * S, 0.0042 * S, 0.0044 * S], rz: -sx * 0.20 });
      }
    } else if (style === 'moustache') {
      for (const sx of [-1, 1]) {
        fp(b, 'hair', gSph(1, 10, 6), sx * 0.0100 * S, F.mouthY + 0.0095 * S, -0.0016 * S, { sc: [0.0110 * S, 0.0048 * S, 0.0050 * S], rz: -sx * 0.18 });
        fp(b, 'hairHi', gSph(1, 8, 4), sx * 0.0155 * S, F.mouthY + 0.0082 * S, -0.0014 * S, { sc: [0.0048 * S, 0.0032 * S, 0.0040 * S], rz: -sx * 0.42 });
      }
      fp(b, 'hair', gSph(1, 8, 4), 0, F.mouthY + 0.0105 * S, -0.0018 * S, { sc: [0.0060 * S, 0.0036 * S, 0.0044 * S] });
    } else if (style === 'full') {
      fp(b, 'hair', gSph(1, 12, 8), 0, F.mouthY - 0.025 * S, -0.0030 * S, { sc: [0.025 * S, 0.022 * S, 0.012 * S] });
      fp(b, 'hairHi', gSph(1, 10, 6), 0, F.mouthY - 0.030 * S, -0.010 * S, { sc: [0.017 * S, 0.014 * S, 0.006 * S] });
      for (const sx of [-1, 1]) {
        for (let k = 0; k < 5; k++) {
          const t = k / 4;
          fp(b, 'hair', gSph(1, 8, 6), sx * (0.016 + t * 0.054) * S, F.mouthY - 0.004 - t * 0.018, -0.0015 * S, { sc: [0.014 * S, (0.028 - t * 0.008) * S, 0.010 * S], rz: sx * (0.25 - t * 0.40) });
        }
        fp(b, 'hair', gSph(1, 8, 5), sx * 0.0115 * S, F.mouthY + 0.0095 * S, -0.0018 * S, { sc: [0.011 * S, 0.0052 * S, 0.0052 * S], rz: -sx * 0.20 });
        /* sideburn */
        fp(b, 'hair', gSph(1, 8, 5), sx * (F.earX - 0.010 * S), F.eyeY + 0.004 * S, 0.0010 * S, { sc: [0.0085 * S, 0.026 * S, 0.008 * S], rz: sx * 0.06 });
      }
    }
    return b.build();
  };
  for (const style of BEARD_STYLES) out.beards[style] = beardBag(style);

  /* ----- eyewear: round / square / shades / aviator (frame + lens or dark shade) ----- */
  for (const style of GLASSES_STYLES) {
    const b = gbag();
    const gx = F.eyeX, gy = F.eyeY, S2 = S;
    for (const sx of [-1, 1]) {
      const ex = sx * gx, q = surfAt(ex, gy), zf = q.z - 0.0095 * S2;
      const fox = sx * (gx + 0.025 * S2);
      if (style === 'round') {
        b.at('frame', gTor(0.0238 * S2, 0.0028 * S2, 6, 16), ex, gy, zf, { ry: q.ry, sc: [1.08, 0.90, 1] });
        b.at('lens', new THREE.CircleGeometry(0.0220 * S2, 16), ex, gy, zf + 0.0006 * S2, { ry: q.ry + Math.PI, sc: [1.04, 0.86, 1] });
      } else if (style === 'square') {
        const w = 0.0215 * S2, h = 0.0165 * S2, th = 0.0026 * S2;
        for (const sy of [-1, 1]) b.at('frame', gBox(w * 2, th, th * 1.4), ex, gy + sy * h, zf, { ry: q.ry });
        for (const sx2 of [-1, 1]) b.at('frame', gBox(th, h * 2, th * 1.4), ex + sx2 * w, gy, zf, { ry: q.ry });
        b.at('lens', new THREE.PlaneGeometry(w * 2 - th, h * 2 - th), ex, gy, zf + 0.0008 * S2, { ry: q.ry + Math.PI, sc: [0.94, 0.9, 1] });
      } else if (style === 'shades') {
        const w = 0.0220 * S2, h = 0.0155 * S2;
        b.at('frame', gRbox(w * 2.05, h * 2.15, 0.004 * S2, 0.005 * S2), ex, gy + 0.0005, zf, { ry: q.ry });
        b.at('shade', gRbox(w * 1.90, h * 1.86, 0.0038 * S2, 0.005 * S2), ex, gy + 0.0005, zf - 0.0012 * S2, { ry: q.ry });
      } else if (style === 'aviator') {
        b.at('frame', gTor(0.0238 * S2, 0.0020 * S2, 5, 16), ex, gy - 0.0015 * S2, zf, { ry: q.ry, sc: [1.00, 1.02, 1] });
        b.at('lens', gSph(1, 10, 8), ex, gy - 0.0015 * S2, zf + 0.0006 * S2, { ry: q.ry, sc: [0.0225 * S2, 0.0215 * S2, 0.0025 * S2] });
        b.at('frame', gBox(0.0035 * S2, 0.0022 * S2, 0.0035 * S2), ex, gy + 0.0105 * S2, zf, { ry: q.ry });
      }
      /* temples to the ears + nose bridge */
      segAt(b, 'frame', 0.0021 * S2, [fox, gy + 0.0035 * S2, zf + 0.002 * S2], [sx * F.earX * 0.93, gy + 0.001, F.cz - 0.004]);
      segAt(b, 'frame', 0.0021 * S2, [sx * F.earX * 0.93, gy + 0.001, F.cz - 0.004], [sx * (F.earX + 0.002), gy - 0.004, F.cz + 0.024]);
    }
    if (style === 'visor') {
      /* wrap-around sport shield: curved frame + shader lens across both eyes */
      const rV = F.rx * 1.075, arcV = 1.22;
      b.at('frame', new THREE.CylinderGeometry(rV, rV, 0.036 * S2, 20, 1, true, Math.PI - arcV * 0.55, arcV * 1.10), 0, gy, F.cz, {});
      b.at('shade', new THREE.CylinderGeometry(rV + 0.0012 * S2, rV + 0.0012 * S2, 0.026 * S2, 20, 1, true, Math.PI - arcV * 0.48, arcV * 0.96), 0, gy, F.cz, {});
      b.at('frame', gRbox(0.022 * S2, 0.008 * S2, 0.007 * S2, 0.003 * S2), 0, gy + 0.015 * S2, F.cz - rV, {});
    } else {
      b.at('frame', gBox(0.016 * S2, style === 'aviator' ? 0.0022 * S2 : 0.0038 * S2, 0.0045 * S2), 0, gy + 0.0005, surfAt(0, gy).z - 0.0095 * S2);
    }
    out.glasses[style] = b.build();
  }

  /* ----- headwear: cap / beanie / bucket / cowboy (sized to sit over the CC0 hair volume) ----- */
  for (const style of HAT_STYLES) {
    const b = gbag();
    if (style === 'none') { out.hats[style] = b.build(); continue; }
    const cx = 0, cy = F.cy, cz = F.cz, rx = F.rx, ry = F.ry, rz = F.rz, ZR = rz / rx;
    if (style === 'cap') {
      b.at('hat', new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), cx, cy + ry * 0.36, cz + 0.002, { sc: [rx * 1.22, ry * 0.96, rz * 1.22] });
      const vg = new THREE.BoxGeometry(rx * 2.02, 0.010 * S, rz * 1.50, 10, 1, 4);
      const vp = vg.attributes.position;
      for (let i = 0; i < vp.count; i++) {
        const vx = vp.getX(i), vy = vp.getY(i), vz = vp.getZ(i);
        const nx = vx / (rx * 1.02), nz = (vz + rz * 0.72) / (rz * 1.50);
        vp.setXYZ(i, vx * (1 - 0.06 * Math.max(0, nz)), vy - nx * nx * 0.014 * S - Math.max(0, nz) * 0.022 * S, vz);
      }
      vg.computeVertexNormals();
      b.at('hat', vg, cx, cy + ry * 0.30, cz - rz * 1.42);
      b.at('shirt', gTor(rx * 1.21, 0.0075 * S, 6, 24), cx, cy + ry * 0.55, cz + 0.002, { rx: Math.PI / 2, sc: [1, 1, ZR] });
      b.at('shirt', gSph(0.010 * S, 8, 6), cx, cy + ry * 1.31, cz + 0.002);
    } else if (style === 'beanie') {
      b.at('hat', new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), cx, cy + ry * 0.38, cz + 0.002, { sc: [rx * 1.20, ry * 0.98, rz * 1.20] });
      b.at('shirt', gTor(rx * 1.15, 0.019 * S, 8, 26), cx, cy + ry * 0.30, cz + 0.002, { rx: Math.PI / 2, sc: [1, 1, ZR] });
      b.at('shirt', gTor(rx * 1.14, 0.010 * S, 6, 26), cx, cy + ry * 0.40, cz + 0.002, { rx: Math.PI / 2, sc: [1, 1, ZR] });
      b.at('shirt', gSph(0.030 * S, 12, 9), cx, cy + ry * 1.42, cz + 0.002, { sc: [1, 0.92, 1] });
    } else if (style === 'bucket') {
      b.at('hat', new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.50), cx, cy + ry * 0.48, cz + 0.002, { sc: [rx * 1.20, ry * 0.82, rz * 1.20] });
      b.at('hat', new THREE.CylinderGeometry(rx * 1.22, rx * 1.92, 0.020 * S, 26, 1, true), cx, cy + ry * 0.64, cz + 0.002, { sc: [1, 1, ZR] });
      b.at('hat', gTor(rx * 1.91, 0.010 * S, 6, 26), cx, cy + ry * 0.64 - 0.010 * S, cz + 0.002, { rx: Math.PI / 2, sc: [1, 1, ZR] });
      b.at('shirt', gTor(rx * 1.19, 0.011 * S, 6, 24), cx, cy + ry * 0.49, cz + 0.002, { rx: Math.PI / 2, sc: [1, 1, ZR] });
    } else if (style === 'cowboy') {
      const crown = gLathe([[rx * 1.00, 0], [rx * 1.14, ry * 0.16], [rx * 1.16, ry * 0.50], [rx * 1.10, ry * 0.74], [rx * 0.88, ry * 0.92], [rx * 0.52, ry * 1.03], [rx * 0.22, ry * 1.065], [0.002, ry * 1.075]], 22);
      b.at('hat', crown, cx, cy + ry * 0.40, cz + 0.002, { sc: [1, 1, ZR] });
      b.at('hat', new THREE.CylinderGeometry(rx * 2.02, rx * 2.02, 0.013 * S, 26, 1, false), cx, cy + ry * 0.40, cz + 0.002, { sc: [1, 1, ZR] });
      b.at('hat', gTor(rx * 2.01, 0.011 * S, 6, 26), cx, cy + ry * 0.40, cz + 0.002, { rx: Math.PI / 2, sc: [1, 1, ZR] });
      for (const sx of [-1, 1]) b.at('hat', gSph(1, 10, 6), cx + sx * rx * 1.72, cy + ry * 0.40 + 0.028 * S, cz + 0.002, { sc: [rx * 0.36, 0.013 * S, rz * 1.05], rz: -sx * 0.42 });
      b.at('shirt', gTor(rx * 1.15, 0.011 * S, 6, 22), cx, cy + ry * 0.49, cz + 0.002, { rx: Math.PI / 2, sc: [1, 1, ZR] });
    } else if (style === 'beret') {
      b.at('hat', gSph(1, 24, 12), cx, cy + ry * 0.86, cz + 0.008, { sc: [rx * 1.36, ry * 0.44, rz * 1.36], rz: 0.18, rx: -0.06 });
      b.at('hat', gSph(1, 16, 8), cx - rx * 0.26, cy + ry * 1.18, cz + 0.006, { sc: [rx * 0.62, ry * 0.16, rz * 0.62], rz: 0.18 });
      b.at('shirt', gTor(rx * 1.10, 0.011 * S, 6, 24), cx, cy + ry * 0.56, cz + 0.002, { rx: Math.PI / 2, sc: [1, 1, ZR] });
    } else if (style === 'tophat') {
      const baseY = cy + ry * 0.62;
      b.at('hat', new THREE.CylinderGeometry(rx * 1.98, rx * 1.98, 0.016 * S, 28, 1, false), cx, baseY, cz + 0.002, { sc: [1, 1, ZR] });
      b.at('hat', gTor(rx * 1.97, 0.011 * S, 6, 28), cx, baseY, cz + 0.002, { rx: Math.PI / 2, sc: [1, 1, ZR] });
      b.at('hat', new THREE.CylinderGeometry(rx * 1.16, rx * 1.24, ry * 1.06, 24, 1, false), cx, baseY + ry * 0.54, cz + 0.002, { sc: [1, 1, ZR] });
      b.at('hat', new THREE.CylinderGeometry(rx * 1.17, rx * 1.17, 0.012 * S, 24, 1, false), cx, baseY + ry * 1.08, cz + 0.002, { sc: [1, 1, ZR] });
      b.at('shirt', gTor(rx * 1.20, 0.014 * S, 6, 24), cx, baseY + ry * 0.16, cz + 0.002, { rx: Math.PI / 2, sc: [1, 1, ZR] });
    }
    out.hats[style] = b.build();
  }

  /* ----- head accessories: earrings / bandana / mask ----- */
  {
    let b = gbag();
    for (const sx of [-1, 1]) {
      b.at('buckle', gSph(0.0068 * S, 6, 5), sx * F.earX * S, F.earY - 0.018 * S, F.cz + F.rz * 0.075);
      b.at('buckle', gTor(0.0115 * S, 0.0024 * S, 5, 14), sx * (F.earX + 0.001) * S, F.earY - 0.036 * S, F.cz + F.rz * 0.075, { ry: Math.PI / 2 });
    }
    out.acc.earrings = b.build();
    b = gbag();
    const by = F.browY + 0.024 * S;
    b.at('bandana', gTor(F.rx * 1.015, 0.0125 * S, 6, 24), 0, by, F.cz + 0.002, { rx: Math.PI / 2, sc: [1, 1, F.rz / F.rx] });
    b.at('bandana', gSph(0.016 * S, 8, 6), 0, by + 0.003, F.cz + F.rz * 1.01, { sc: [1.2, 0.82, 0.7] });
    b.at('bandana', gSph(1, 8, 5), -0.012 * S, by - 0.028 * S, F.cz + F.rz * 1.08, { sc: [0.011 * S, 0.028 * S, 0.006 * S], rz: -0.25 });
    b.at('bandana', gSph(1, 8, 5), 0.012 * S, by - 0.026 * S, F.cz + F.rz * 1.08, { sc: [0.011 * S, 0.026 * S, 0.006 * S], rz: 0.25 });
    out.acc.bandana = b.build();
    b = gbag();
    const mz = surfAt(0, F.mouthY).z;
    b.at('white', gSph(1, 14, 10), 0, F.mouthY + 0.004 * S, mz + 0.0032 * S, { sc: [F.rx * 0.72, 0.046 * S, 0.032 * S] });
    b.at('white', gSph(1, 10, 7), 0, F.mouthY + 0.030 * S, surfAt(0, F.mouthY + 0.030 * S).z - 0.004 * S, { sc: [0.017 * S, 0.016 * S, 0.015 * S] });
    for (let k = -1; k <= 1; k++) b.at('dark', gBox(F.rx * 0.95, 0.0020 * S, 0.0020 * S), 0, F.mouthY + 0.012 * S + k * 0.010 * S, mz - 0.024 * S);
    for (const sx of [-1, 1]) {
      segAt(b, 'white', 0.0024 * S, [sx * F.rx * 0.56, F.mouthY + 0.012 * S, mz + 0.004 * S], [sx * F.earX * 0.96, F.eyeY - 0.002, F.cz + F.rz * 0.06]);
    }
    out.acc.mask = b.build();
  }
  return out;
}
function chBuildAccGeo() {
  const out = {};
  let b = gbag();
  b.at('buckle', gTor(0.066, 0.0055, 6, 22), 0, 0.468, -0.012, { rx: Math.PI / 2 + 0.22, sc: [1.0, 1.0, 0.86] });
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; b.at('buckle', gSph(0.0062, 5, 4), Math.cos(a) * 0.064, 0.462 - Math.sin(a) * 0.010, -0.012 - Math.sin(a) * 0.052); }
  segAt(b, 'buckle', 0.0032, [0.012, 0.418, -0.096], [0.010, 0.386, -0.116]);
  b.at('buckle', gRbox(0.026, 0.030, 0.009, 0.005), 0.010, 0.366, -0.122, { rz: 0.05 });
  b.at('dark', gBox(0.012, 0.014, 0.004), 0.010, 0.366, -0.1275);
  out.chain = b.build();
  b = gbag();
  b.at('dark', gTor(0.043, 0.0065, 5, 18), 0.004, -0.238, 0.0, { rx: Math.PI / 2, sc: [1.02, 1, 1.04] });
  b.at('buckle', gRbox(0.038, 0.046, 0.014, 0.006), 0.004, -0.238, -0.043);
  b.at('dark', gBox(0.025, 0.031, 0.004), 0.004, -0.238, -0.0515);
  b.at('white', gBox(0.0022, 0.015, 0.002), 0.004, -0.244, -0.0535);
  b.at('white', gBox(0.015, 0.0022, 0.002), 0.004, -0.238, -0.0535);
  b.at('buckle', gBox(0.006, 0.012, 0.008), 0.020, -0.216, 0.0);
  out.watch = b.build();
  /* compact backpack: rounded main bag on the back (front/back are -/+z in torso-local space),
     front pocket + zipper pulls + padded shoulder straps that wrap over the shoulders onto the chest */
  b = gbag();
  b.at('shirtDk', gRbox(0.270, 0.340, 0.130, 0.045), 0, 0.285, 0.182);
  b.at('shirtDk', gRbox(0.205, 0.150, 0.052, 0.028), 0, 0.228, 0.258);
  b.at('shirtDk', gSph(1, 12, 8), 0, 0.446, 0.142, { sc: [0.112, 0.042, 0.036] });
  b.at('dark', gTor(0.044, 0.007, 5, 14, Math.PI), 0, 0.474, 0.172, { rz: 0 });
  b.at('buckle', gBox(0.020, 0.022, 0.008), 0, 0.306, 0.290);
  b.at('buckle', gBox(0.012, 0.058, 0.006), 0.072, 0.306, 0.286);
  b.at('dark', gTor(0.017, 0.004, 4, 10), 0.072, 0.345, 0.286, {});
  for (const sx of [-1, 1]) {
    segAt(b, 'dark', 0.0125, [sx * 0.100, 0.448, 0.125], [sx * 0.108, 0.505, 0.025]);
    segAt(b, 'dark', 0.0125, [sx * 0.108, 0.505, 0.025], [sx * 0.108, 0.468, -0.086]);
    segAt(b, 'dark', 0.0125, [sx * 0.108, 0.468, -0.086], [sx * 0.105, 0.370, -0.128]);
    segAt(b, 'dark', 0.0125, [sx * 0.105, 0.370, -0.128], [sx * 0.104, 0.268, -0.112]);
    segAt(b, 'dark', 0.0110, [sx * 0.104, 0.268, -0.112], [sx * 0.112, 0.240, 0.118]);
    b.at('shirtDk', gRbox(0.026, 0.050, 0.030, 0.008), sx * 0.108, 0.398, -0.126, {});
    b.at('buckle', gRbox(0.020, 0.016, 0.010, 0.003), sx * 0.108, 0.398, -0.143, {});
    b.at('dark', gTor(0.017, 0.004, 4, 10), sx * 0.108, 0.370, -0.140, { rx: 0.12 });
  }
  out.backpack = b.build();
  return out;
}
function charMatKit(skin, shirt, pants, shoes, hair, eye, pattern) {
  pattern = pattern || 'solid';
  const key = skin + '|' + shirt + '|' + pants + '|' + shoes + '|' + hair + '|' + eye + '|' + pattern;
  let K = CH_MAT.get(key);
  if (K) return K;
  const dark = (h, k) => new THREE.Color(h).multiplyScalar(k).getHex();
  const light = (h, s, l) => new THREE.Color(h).offsetHSL(0, s, l).getHex();
  const fabric = sc => ({ bumpMap: chTwillBump, bumpScale: sc });
  const denim = sc => ({ bumpMap: chDenimBump, bumpScale: sc });
  const knit = sc => ({ bumpMap: chKnitBump, bumpScale: sc });
  const hairF = sc => ({ bumpMap: chHairBump, bumpScale: sc });
  const sk = sc => ({ map: chSkinMap, bumpMap: chSkinBump, bumpScale: sc });
  /* skin hex values are authored in sRGB; convert to linear so the procedural fallback matches the CC0 hero kit */
  const skLin = new THREE.Color(skin).convertSRGBToLinear();
  const skDk = skLin.clone().multiplyScalar(0.76);
  const skHi = skLin.clone().lerp(new THREE.Color(0xffffff), 0.12);
  K = {
    _key: key,
    mSkin: mat(Object.assign({ color: skLin, roughness: 0.62, metalness: 0 }, sk(0.0026))),
    mSkinDk: mat(Object.assign({ color: skDk, roughness: 0.68, metalness: 0 }, sk(0.0024))),
    mSkinHi: mat(Object.assign({ color: skHi, roughness: 0.50, metalness: 0 }, sk(0.0016))),
    mShirt: mat(Object.assign({ color: shirt, roughness: 0.90, metalness: 0 }, fabric(0.006), chPatternMap(pattern) ? { map: chPatternMap(pattern) } : {})),
    mShirtDk: mat(Object.assign({ color: dark(shirt, 0.64), roughness: 0.93, metalness: 0 }, fabric(0.005))),
    mCuff: mat(Object.assign({ color: dark(shirt, 0.78), roughness: 0.94, metalness: 0 }, knit(0.007))),
    mPants: mat(Object.assign({ color: pants, roughness: 0.92, metalness: 0 }, denim(0.007))),
    mPantsDk: mat(Object.assign({ color: dark(pants, 0.68), roughness: 0.93, metalness: 0 }, denim(0.005))),
    mShoes: chPhysMat({ color: shoes, roughness: 0.16, metalness: 0.02, clearcoat: 0.55, clearcoatRoughness: 0.28, envMapIntensity: 0.7 }),
    mSole: mat({ color: 0xe6e4de, roughness: 0.78, metalness: 0 }),
    mSock: mat(Object.assign({ color: 0xc9cbd0, roughness: 0.94, metalness: 0 }, knit(0.006))),
    mHair: mat(Object.assign({ color: hair, roughness: 0.62, metalness: 0, side: THREE.DoubleSide }, hairF(0.006))),
    mHairHi: mat(Object.assign({ color: new THREE.Color(hair).offsetHSL(0.01, 0.05, 0.075).getHex(), roughness: 0.55, metalness: 0, side: THREE.DoubleSide }, hairF(0.005))),
    mDark: mat({ color: 0x14131a, roughness: 0.50, metalness: 0 }),
    mWhite: mat({ color: 0xf6f2ec, roughness: 0.25, metalness: 0 }),
    mIris: chPhysMat({ color: eye, roughness: 0.12, metalness: 0, clearcoat: 0.85, clearcoatRoughness: 0.08, envMapIntensity: 0.8 }),
    mLip: mat({ color: 0xb56a5f, roughness: 0.60, metalness: 0 }),
    mLipDk: mat({ color: 0x8a4a44, roughness: 0.65, metalness: 0 }),
    mFrame: mat({ color: 0x17181f, roughness: 0.22, metalness: 0.85 }),
    mLens: chPhysMat({ color: 0x9ec0de, roughness: 0.06, metalness: 0.05, transparent: true, opacity: 0.24, clearcoat: 1.0, clearcoatRoughness: 0.04, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.1 }),
    mBuckle: mat({ color: 0xc8ccd4, roughness: 0.20, metalness: 0.92 }),
    mHpBand: mat(Object.assign({ color: 0x17181d, roughness: 0.60, metalness: 0 }, fabric(0.005))),
    mHpTrim: mat({ color: 0x4a5162, roughness: 0.24, metalness: 0.90 }),
    mStubble: mat(Object.assign({ color: new THREE.Color(hair).lerp(new THREE.Color(skin), 0.42).getHex(), roughness: 0.86, metalness: 0 }, hairF(0.004))),
    mShade: chPhysMat({ color: 0x0c0d12, roughness: 0.08, metalness: 0.25, clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 1.2 }),
    mBandana: mat(Object.assign({ color: 0xb83232, roughness: 0.88, metalness: 0 }, fabric(0.005))),
    mHat: mat(Object.assign({ color: 0x23262f, roughness: 0.88, metalness: 0, side: THREE.DoubleSide }, fabric(0.005)))
  };
  for (const k of CH_MKEYS) if (K[k] && K[k].userData) K[k].userData.sharedMat = true;
  CH_MAT.set(key, K);
  return K;
}

/* ---------- geometry kit ---------- */
function chGeoKit() {
  if (CH_GEO.kit) return CH_GEO.kit;
  const K = {};

  /* ===== pelvis: tapered hips + fly/pocket seams; belt kept as its own toggleable kit ===== */
  {
    const b = gbag();
    b.put('pants', loftGeo([
      [0.135, 0.001, 0.001, 0, 0],
      [0.128, 0.140, 0.094, 0.002, 0],
      [0.106, 0.160, 0.106, 0.003, 0],
      [0.062, 0.168, 0.112, 0.004, 0],
      [0.016, 0.172, 0.116, 0.004, 0],
      [-0.030, 0.170, 0.116, 0.004, 0],
      [-0.062, 0.160, 0.108, 0.005, 0],
      [-0.082, 0.145, 0.098, 0.004, 0],
      [-0.098, 0.001, 0.001, 0, 0]
    ], 18));
    for (const sx of [-1, 1]) b.at('pantsDk', gBox(0.006, 0.086, 0.007), sx * 0.102, 0.040, -0.095, { rz: -sx * 0.34, ry: -sx * 0.32 });
    b.at('pantsDk', gBox(0.005, 0.100, 0.006), 0, -0.004, -0.114);
    K.pelvis = b.build();
    const bb = gbag();
    bb.put('dark', loftGeo([
      [0.129, 0.150, 0.100, 0.003, 0],
      [0.126, 0.167, 0.114, 0.003, 0],
      [0.116, 0.171, 0.118, 0.003, 0],
      [0.102, 0.172, 0.119, 0.003, 0],
      [0.091, 0.167, 0.114, 0.003, 0],
      [0.088, 0.150, 0.100, 0.003, 0]
    ], 20));
    bb.at('buckle', gRbox(0.054, 0.036, 0.014, 0.004), 0, 0.108, -0.118);
    bb.at('dark', gBox(0.030, 0.018, 0.008), 0, 0.108, -0.125);
    for (const sx of [-1, 1]) {
      bb.at('pantsDk', gBox(0.013, 0.044, 0.012), sx * 0.074, 0.108, -0.104);
      bb.at('pantsDk', gBox(0.013, 0.044, 0.012), sx * 0.074, 0.108, 0.110);
    }
    K.belt = bb.build();
  }

  /* ===== legs: bottom-style variants (thighs + lower legs) ===== */
  const buildThigh = (sx, bottom) => {
    const b = gbag();
    if (bottom === 'shorts') {
      b.put('pants', loftGeo([
        [0.070, 0.001, 0.001, 0, 0],
        [0.054, 0.068, 0.074, 0.000, 0],
        [0.022, 0.086, 0.091, 0.001, 0],
        [-0.060, 0.090, 0.095, 0.000, 0],
        [-0.160, 0.084, 0.088, -0.002, 0],
        [-0.250, 0.080, 0.084, -0.002, 0],
        [-0.300, 0.086, 0.090, -0.002, 0],
        [-0.318, 0.076, 0.080, -0.002, 0],
        [-0.322, 0.001, 0.001, -0.002, 0]
      ], 14));
      b.at('pants', gSph(0.088, 12, 8), 0, 0.008, 0, { sc: [1.0, 0.86, 1.03] });
      b.at('pantsDk', gBox(0.005, 0.240, 0.008), sx * 0.086, -0.130, 0.012);
      b.at('pantsDk', gTor(0.079, 0.008, 4, 14), 0, -0.304, -0.002, { rx: Math.PI / 2, sc: [1.03, 1.10, 1.04] });
    } else {
      b.put('pants', loftGeo([
        [0.070, 0.001, 0.001, 0, 0],
        [0.054, 0.066, 0.072, 0.000, 0],
        [0.022, 0.084, 0.089, 0.001, 0],
        [-0.040, 0.089, 0.094, 0.000, 0],
        [-0.110, 0.084, 0.089, -0.002, 0],
        [-0.190, 0.076, 0.081, -0.003, 0],
        [-0.270, 0.069, 0.073, -0.002, 0],
        [-0.350, 0.063, 0.067, -0.001, 0],
        [-0.420, 0.059, 0.062, 0.000, 0],
        [-0.458, 0.001, 0.001, 0.000, 0]
      ], 14));
      b.at('pants', gSph(0.086, 12, 8), 0, 0.008, 0, { sc: [1.0, 0.86, 1.03] });
      if (bottom === 'cargo') {
        b.at('pantsDk', gRbox(0.028, 0.112, 0.090, 0.010), sx * 0.080, -0.158, -0.004);
        b.at('pants', gRbox(0.032, 0.034, 0.096, 0.009), sx * 0.083, -0.104, -0.004);
      } else if (bottom === 'jeans') {
        b.at('pantsDk', gRbox(0.022, 0.070, 0.092, 0.008), sx * 0.078, -0.070, -0.004);
        b.at('buckle', gSph(0.006, 5, 4), sx * 0.088, -0.036, -0.048);
      } else if (bottom === 'joggers') {
        b.at('pantsDk', gBox(0.006, 0.220, 0.010), sx * 0.084, -0.140, -0.004);
      }
      b.at('pantsDk', gBox(0.005, 0.300, 0.008), sx * 0.080, -0.190, 0.014);
    }
    return b.build();
  };
  K.thighs = {}; K.legLower = {};
  for (const bt of BOTTOM_STYLES) {
    K.thighs[bt] = { L: buildThigh(1, bt), R: buildThigh(-1, bt) };
    K.legLower[bt] = {};
    for (const sx of [1, -1]) {
      const b = gbag(), side = sx > 0 ? 'L' : 'R';
      if (bt === 'shorts') {
        /* bare calf + ankle sock below the shorts hem */
        b.at('skin', gSph(0.047, 10, 7), 0, 0.000, 0.000, { sc: [1.0, 0.94, 1.04] });
        b.put('skin', loftGeo([
          [0.036, 0.001, 0.001, 0.000, 0],
          [0.020, 0.050, 0.054, 0.000, 0],
          [-0.030, 0.052, 0.056, 0.004, 0],
          [-0.090, 0.048, 0.052, 0.007, 0],
          [-0.170, 0.044, 0.047, 0.004, 0],
          [-0.250, 0.038, 0.041, 0.001, 0],
          [-0.320, 0.034, 0.037, 0.000, 0],
          [-0.366, 0.032, 0.034, 0.000, 0]
        ], 12));
        b.at('skinDk', gSph(0.042, 10, 6), 0, -0.002, -0.036, { sc: [1.0, 1.0, 0.32] });   // kneecap shade
        b.at('sock', gCyl(0.037, 0.035, 0.080, 12), 0, -0.335, 0.001);
        b.at('cuff', gTor(0.038, 0.005, 4, 12), 0, -0.296, 0.001, { rx: Math.PI / 2 });
      } else {
        b.at('pants', gSph(0.063, 12, 8), 0, -0.002, 0.000, { sc: [1.0, 0.92, 1.04] });
        b.put('pants', loftGeo([
          [0.034, 0.001, 0.001, 0, 0],
          [0.020, 0.054, 0.057, 0.000, 0],
          [-0.030, 0.060, 0.064, 0.004, 0],
          [-0.090, 0.062, 0.067, 0.007, 0],
          [-0.170, 0.056, 0.060, 0.004, 0],
          [-0.250, 0.049, 0.052, 0.001, 0],
          [-0.320, 0.044, 0.046, 0.000, 0],
          [-0.356, 0.042, 0.044, 0.000, 0],
          [-0.372, 0.001, 0.001, 0.000, 0]
        ], 12));
        if (bt === 'joggers') {
          b.at('pantsDk', gLathe([[0.034, -0.408], [0.043, -0.402], [0.046, -0.396], [0.0435, -0.391], [0.046, -0.386], [0.0435, -0.382], [0.046, -0.377], [0.043, -0.371], [0.036, -0.364]], 12), 0, 0, 0);
        } else {
          b.at('pantsDk', gTor(0.044, 0.009, 4, 12), 0, -0.356, 0.000, { rx: Math.PI / 2 });
          if (bt === 'jeans') b.at('pantsDk', gBox(0.004, 0.300, 0.006), sx * 0.058, -0.190, 0.004);
        }
        b.at('sole', gCyl(0.040, 0.038, 0.070, 10), 0, -0.370, 0.002);
      }
      K.legLower[bt][side] = b.build();
    }
  }

  /* ===== shoes: sneakers / canvas / boots / sandals (independent of bottoms) ===== */
  const buildShoe = (sx, style) => {
    const b = gbag();
    if (style === 'sandals') {
      b.at('sole', gExtrudeSide([[-0.198, -0.430], [0.104, -0.430], [0.106, -0.443], [-0.190, -0.443]], 0.132, 0.004, 0.003, 1), 0, 0, 0);
      b.at('dark', gRbox(0.126, 0.016, 0.270, 0.018), 0, -0.425, -0.048);
      b.at('skin', gRbox(0.118, 0.040, 0.250, 0.020), 0, -0.402, -0.048);
      b.at('skin', gSph(0.058, 10, 8), 0, -0.398, -0.150, { sc: [1.0, 0.58, 0.92] });
      for (const zz of [-0.110, -0.020, 0.050]) b.at('dark', gBox(0.132, 0.014, 0.034), 0, -0.374, zz);
      b.at('dark', gBox(0.038, 0.012, 0.130), 0, -0.372, -0.070);
      b.at('skin', gSph(0.016, 6, 5), 0, -0.376, 0.036, { sc: [1.6, 1.0, 1.2] });  // heel
      return b.build();
    }
    if (style === 'boots') {
      b.at('pantsDk', gExtrudeSide([[-0.198, -0.432], [0.104, -0.432], [0.106, -0.446], [-0.190, -0.446]], 0.142, 0.005, 0.004, 1), 0, 0, 0);
      b.at('pantsDk', gExtrudeSide([[-0.200, -0.418], [0.106, -0.418], [0.108, -0.434], [-0.196, -0.434]], 0.138, 0.004, 0.003, 1), 0, 0, 0);
      for (let i = 0; i < 5; i++) b.at('pantsDk', gBox(0.112, 0.008, 0.022), 0, -0.446, -0.158 + i * 0.054);
      b.at('shoes', gRbox(0.136, 0.098, 0.270, 0.044), 0, -0.368, -0.048);
      b.at('shoes', gSph(0.068, 10, 8), 0, -0.386, -0.142, { sc: [1.02, 0.68, 0.95] });
      b.at('shoes', gCyl(0.058, 0.066, 0.185, 12), 0, -0.300, 0.016);                 // tall shaft
      b.at('pantsDk', gTor(0.062, 0.010, 4, 12), 0, -0.214, 0.016, { rx: Math.PI / 2 });
      b.at('pantsDk', gBox(0.032, 0.120, 0.010), 0, -0.270, 0.014);                    // pull tab / back seam
      for (let i = 0; i < 4; i++) b.at('sole', gBox(0.070, 0.006, 0.010), 0, -0.300 + i * 0.018, -0.060, { rx: -0.22 });
      b.at('shoes', gRbox(0.092, 0.050, 0.024, 0.010), 0, -0.310, -0.076, { rx: -0.42 });
      return b.build();
    }
    const canvas = style === 'canvas';
    /* outsole / midsole stack */
    b.at(canvas ? 'sole' : 'pantsDk', gExtrudeSide([[-0.198, -0.430], [0.104, -0.430], [0.106, -0.443], [-0.190, -0.443]], canvas ? 0.128 : 0.138, 0.004, 0.003, 1), 0, 0, 0);
    b.at('sole', gExtrudeSide([[-0.206, -0.412], [0.106, -0.412], [0.110, -0.431], [-0.198, -0.431]], canvas ? 0.134 : 0.150, canvas ? 0.004 : 0.006, 0.004, 1), 0, 0, 0);
    if (canvas) {
      b.at('white', gExtrudeSide([[-0.200, -0.414], [0.102, -0.414], [0.104, -0.402], [-0.198, -0.402]], 0.132, 0.002, 0.002, 1), 0, 0, 0);
      b.at('shoes', gRbox(0.124, 0.080, 0.252, 0.036), 0, -0.368, -0.048);
      b.at('white', gSph(0.062, 10, 8), 0, -0.380, -0.150, { sc: [1.0, 0.60, 0.86] });
      b.at('white', gBox(0.126, 0.012, 0.030), 0, -0.412, -0.105);
      for (let i = 0; i < 4; i++) b.at('white', gBox(0.064, 0.005, 0.008), 0, -0.330 + i * 0.009, -0.110 + i * 0.020, { rx: -0.30 });
      b.at('shoes', gCyl(0.046, 0.050, 0.036, 10), 0, -0.318, 0.040);
    } else {
      for (let i = 0; i < 4; i++) b.at('pantsDk', gBox(0.104, 0.005, 0.020), 0, -0.445, -0.150 + i * 0.058);
      b.at('shoes', gRbox(0.132, 0.088, 0.262, 0.040), 0, -0.372, -0.048);
      b.at('shoes', gSph(0.066, 10, 8), 0, -0.388, -0.142, { sc: [1.02, 0.66, 0.95] });
      b.at('sole', gRbox(0.120, 0.040, 0.070, 0.020), 0, -0.400, -0.176);
      b.at('pantsDk', gRbox(0.134, 0.086, 0.086, 0.030), 0, -0.366, 0.062);
      b.at('sole', gBox(0.028, 0.046, 0.018), 0, -0.318, 0.098);
      b.at('shoes', gRbox(0.080, 0.048, 0.022, 0.010), 0, -0.324, -0.085, { rx: -0.55 });
      b.at('pantsDk', gBox(0.090, 0.018, 0.110), 0, -0.334, -0.075, { rx: -0.28 });
      for (let i = 0; i < 4; i++) b.at('sole', gBox(0.058, 0.006, 0.008), 0, -0.342 + i * 0.006, -0.120 + i * 0.023, { rx: -0.28 });
      for (const ax of [-1, 1]) {
        b.at('sole', gBox(0.006, 0.020, 0.100), ax * 0.068, -0.376, -0.048, { rx: -0.12 });
        b.at('sole', gSph(0.0075, 5, 4), ax * 0.070, -0.360, -0.112, { sc: [0.5, 1, 1] });
      }
      b.at('pantsDk', gTor(0.041, 0.011, 4, 12), 0, -0.322, 0.018, { rx: Math.PI / 2, sc: [1.0, 1.15, 1.0] });
    }
    return b.build();
  };
  K.shoes = {};
  for (const st of SHOE_STYLES) K.shoes[st] = { L: buildShoe(1, st), R: buildShoe(-1, st) };

  /* ===== torso: outfit-top variants ===== */
  const buildTorso = (style) => {
    const b = gbag();
    const bodyLoft = (lift, slim) => loftGeo([
      [0.526, 0.001, 0.001, 0.004, 0],
      [0.520, 0.058, 0.055, 0.004, 0],
      [0.505, 0.088, 0.072, 0.004, 0],
      [0.482, 0.146 - slim, 0.093, 0.002, 0],
      [0.448, 0.184 - slim, 0.114, -0.002, 0],
      [0.400, 0.192 - slim, 0.124, -0.006, 0],
      [0.330, 0.184 - slim, 0.122, -0.008, 0],
      [0.250, 0.170 - slim * 0.6, 0.114, -0.006, 0],
      [0.170, 0.158, 0.106, -0.002, 0],
      [0.100, 0.154, 0.103, 0.000, 0],
      [0.050, 0.158 + lift, 0.105 + lift * 0.4, 0.001, 0],
      [0.020, 0.158 + lift, 0.105 + lift * 0.4, 0.002, 0],
      [0.005, 0.001, 0.001, 0.002, 0]
    ], 16);
    if (style === 'hoodie') {
      b.put('shirt', bodyLoft(0, 0));
      b.put('cuff', loftGeo([
        [0.046, 0.148, 0.099, 0.002, 0], [0.042, 0.161, 0.108, 0.002, 0], [0.028, 0.164, 0.110, 0.002, 0],
        [0.010, 0.165, 0.111, 0.002, 0], [-0.002, 0.160, 0.108, 0.002, 0], [-0.006, 0.146, 0.097, 0.002, 0]
      ], 18));
      b.at('cuff', gTor(0.064, 0.014, 5, 16), 0, 0.512, 0.004, { rx: Math.PI / 2 + 0.10, sc: [1.05, 0.92, 1] });
      b.at('shirtDk', gSph(1, 12, 8), 0, 0.462, 0.086, { sc: [0.118, 0.080, 0.058], rx: 0.30 });
      b.at('shirtDk', gTor(0.064, 0.012, 4, 12, Math.PI), 0, 0.476, 0.064, { rx: 1.02 });
      b.at('cuff', new THREE.CylinderGeometry(0.156, 0.162, 0.116, 14, 1, true, Math.PI * 0.74, Math.PI * 0.52), 0, 0.100, -0.004, { sc: [0.98, 1, 0.76] });
      for (const sx of [-1, 1]) {
        b.at('shirtDk', gBox(0.006, 0.086, 0.008), sx * 0.088, 0.118, -0.099, { rz: sx * 0.35, ry: -sx * 0.4 });
        b.at('shirtDk', gBox(0.005, 0.005, 0.150), sx * 0.188, 0.450, 0.000, { rz: -sx * 0.30 });
        segAt(b, 'sole', 0.0042, [sx * 0.028, 0.435, -0.124], [sx * 0.034, 0.315, -0.132]);
        b.at('sole', gCyl(0.0052, 0.0052, 0.020, 5), sx * 0.0345, 0.304, -0.133, { rx: -0.07 });
      }
    } else if (style === 'tee' || style === 'polo') {
      b.put('shirt', bodyLoft(0, 0.004));
      b.at('cuff', gTor(0.060, 0.010, 5, 16), 0, 0.514, 0.004, { rx: Math.PI / 2, sc: [1.04, 0.94, 1] });
      b.at('shirtDk', gTor(0.160, 0.008, 4, 18), 0, 0.030, 0.002, { rx: Math.PI / 2, sc: [1.0, 0.67, 1] });
      if (style === 'polo') {
        for (const sx of [-1, 1]) {
          b.at('cuff', gRbox(0.070, 0.042, 0.012, 0.008), sx * 0.040, 0.496, -0.070, { rz: sx * 0.32, rx: 0.25 });
        }
        b.at('cuff', gBox(0.030, 0.105, 0.010), 0, 0.448, -0.122);
        for (let i = 0; i < 2; i++) b.at('sole', gSph(0.005, 5, 4), 0, 0.474 - i * 0.034, -0.129);
      }
    } else if (style === 'tank') {
      b.put('shirt', bodyLoft(0, 0.012));
      b.at('cuff', gTor(0.076, 0.011, 5, 16), 0, 0.506, 0.004, { rx: Math.PI / 2 + 0.12, sc: [1.10, 0.82, 1] });
      for (const sx of [-1, 1]) b.at('shirt', gRbox(0.050, 0.150, 0.090, 0.018), sx * 0.110, 0.455, 0.004);
      b.at('shirtDk', gTor(0.160, 0.007, 4, 18), 0, 0.036, 0.002, { rx: Math.PI / 2, sc: [1.0, 0.68, 1] });
    } else if (style === 'jacket' || style === 'flannel') {
      b.put('shirt', bodyLoft(0.004, 0.002));
      b.put('shirtDk', loftGeo([
        [0.030, 0.164, 0.110, 0.002, 0], [0.010, 0.170, 0.114, 0.002, 0], [-0.004, 0.164, 0.110, 0.002, 0]
      ], 18));
      b.at('cuff', gTor(0.064, 0.013, 5, 16), 0, 0.514, 0.004, { rx: Math.PI / 2 + 0.10, sc: [1.04, 0.94, 1] });
      for (const sx of [-1, 1]) {
        b.at('shirtDk', gRbox(0.080, 0.180, 0.020, 0.010), sx * 0.070, 0.448, -0.110, { rz: sx * 0.34, rx: -0.06 });
        b.at('shirtDk', gRbox(0.060, 0.028, 0.016, 0.008), sx * 0.118, 0.214, -0.092, { rx: 0.10 });
        if (style === 'flannel') b.at('shirtDk', gRbox(0.070, 0.060, 0.012, 0.008), sx * 0.095, 0.372, -0.112, { rx: -0.04 });
        b.at('shirtDk', gBox(0.016, 0.400, 0.012), sx * 0.086, 0.340, -0.118, { rz: -sx * 0.03 });
      }
      b.at('sole', gBox(0.010, 0.430, 0.010), 0, 0.320, -0.127);
      for (let i = 0; i < 5; i++) b.at('buckle', gBox(0.022, 0.008, 0.008), 0, 0.480 - i * 0.082, -0.133);
      b.at('shirtDk', gTor(0.064, 0.011, 4, 12, Math.PI), 0, 0.520, 0.024, { rx: 0.90 });
    }
    return b.build();
  };
  K.torsos = {};
  for (const t of TOP_STYLES) K.torsos[t] = buildTorso(t);

  /* ===== arms + forearms per top style (sleeve length / bare arms follow the outfit) ===== */
  const buildArm = (sx, style) => {
    const b = gbag();
    const sleeveless = style === 'tank';
    const shortSleeve = style === 'tee' || style === 'polo';
    if (sleeveless) {
      b.at('skin', gSph(0.070, 12, 8), -sx * 0.006, 0.022, 0.000, { sc: [0.96, 1.02, 1.0] });
      b.put('skin', loftGeo([
        [0.060, 0.001, 0.001, 0, -sx * 0.012],
        [0.040, 0.056, 0.058, 0, -sx * 0.008],
        [0.010, 0.062, 0.064, 0, -sx * 0.004],
        [-0.060, 0.060, 0.062, 0, sx * 0.002],
        [-0.160, 0.052, 0.054, 0, sx * 0.005],
        [-0.285, 0.046, 0.048, 0, sx * 0.005],
        [-0.306, 0.001, 0.001, 0, sx * 0.005]
      ], 12));
      return b.build();
    }
    if (shortSleeve) {
      b.put('shirt', loftGeo([
        [0.068, 0.001, 0.001, 0, -sx * 0.014],
        [0.058, 0.044, 0.046, 0, -sx * 0.014],
        [0.040, 0.062, 0.066, 0, -sx * 0.012],
        [0.010, 0.070, 0.074, 0, -sx * 0.004],
        [-0.060, 0.070, 0.074, 0, sx * 0.002],
        [-0.120, 0.067, 0.070, 0, sx * 0.002],
        [-0.140, 0.066, 0.069, 0, sx * 0.002]
      ], 12));
      b.at('shirt', gSph(0.078, 12, 8), -sx * 0.006, 0.022, 0.000, { sc: [0.96, 1.02, 1.0] });
      b.at('cuff', gTor(0.066, 0.008, 4, 14), 0, -0.138, sx * 0.002, { rx: Math.PI / 2, sc: [1.02, 1.06, 1] });
      b.put('skin', loftGeo([
        [-0.134, 0.001, 0.001, 0, sx * 0.002],
        [-0.140, 0.060, 0.062, 0, sx * 0.002],
        [-0.200, 0.056, 0.058, 0, sx * 0.004],
        [-0.285, 0.050, 0.052, 0, sx * 0.005],
        [-0.306, 0.001, 0.001, 0, sx * 0.005]
      ], 12));
      return b.build();
    }
    b.put('shirt', loftGeo([
      [0.068, 0.001, 0.001, 0, -sx * 0.014],
      [0.058, 0.044, 0.046, 0, -sx * 0.014],
      [0.040, 0.062, 0.066, 0, -sx * 0.012],
      [0.010, 0.070, 0.074, 0, -sx * 0.004],
      [-0.040, 0.072, 0.076, 0, sx * 0.002],
      [-0.110, 0.068, 0.072, 0, sx * 0.004],
      [-0.200, 0.060, 0.063, 0, sx * 0.006],
      [-0.285, 0.054, 0.056, 0, sx * 0.005],
      [-0.306, 0.001, 0.001, 0, sx * 0.005]
    ], 12));
    b.at('shirt', gSph(0.078, 12, 8), -sx * 0.006, 0.022, 0.000, { sc: [0.96, 1.02, 1.0] });
    if (style === 'jacket' || style === 'flannel') {
      b.at('shirtDk', gTor(0.066, 0.010, 4, 14), 0, 0.020, 0.000, { rx: Math.PI / 2, sc: [1.02, 1.04, 1] });
      b.at('shirtDk', gBox(0.008, 0.270, 0.010), sx * 0.064, -0.120, 0.006);
    }
    return b.build();
  };
  const buildElbow = (sx, style) => {
    const b = gbag();
    const bare = style === 'tank' || style === 'tee' || style === 'polo';
    if (bare) {
      b.at('skin', gSph(0.050, 10, 7), 0, 0.002, 0, { sc: [1.0, 0.94, 1.04] });
      b.put('skin', loftGeo([
        [0.030, 0.001, 0.001, 0, sx * 0.004],
        [0.022, 0.045, 0.047, 0, sx * 0.004],
        [-0.010, 0.050, 0.052, 0.001, sx * 0.005],
        [-0.070, 0.049, 0.051, 0.002, sx * 0.005],
        [-0.150, 0.043, 0.045, 0.001, sx * 0.005],
        [-0.225, 0.038, 0.039, 0, sx * 0.005],
        [-0.266, 0.036, 0.037, 0, sx * 0.005],
        [-0.272, 0.001, 0.001, 0, sx * 0.005]
      ], 12));
      if (style === 'tee' || style === 'polo') {
        b.at('skinDk', gSph(0.040, 8, 5), 0, -0.050, -0.030, { sc: [1.0, 1.35, 0.40] });
      }
      return b.build();
    }
    b.at('shirt', gSph(0.052, 10, 7), 0, 0.002, 0, { sc: [1.0, 0.94, 1.04] });
    b.put('shirt', loftGeo([
      [0.030, 0.001, 0.001, 0, sx * 0.004],
      [0.022, 0.047, 0.049, 0, sx * 0.004],
      [-0.010, 0.052, 0.054, 0.001, sx * 0.005],
      [-0.070, 0.050, 0.052, 0.002, sx * 0.005],
      [-0.150, 0.044, 0.046, 0.001, sx * 0.005],
      [-0.225, 0.039, 0.040, 0, sx * 0.005],
      [-0.260, 0.037, 0.038, 0, sx * 0.005],
      [-0.266, 0.001, 0.001, 0, sx * 0.005]
    ], 12));
    b.at('cuff', gLathe([[0.032, -0.274], [0.041, -0.268], [0.044, -0.262], [0.0415, -0.257], [0.044, -0.252], [0.0415, -0.247], [0.044, -0.242], [0.041, -0.236], [0.036, -0.232]], 12), sx * 0.005, 0, 0);
    if (style === 'jacket' || style === 'flannel') {
      b.at('shirtDk', gBox(0.008, 0.180, 0.010), sx * 0.045, -0.120, 0.004);
    }
    return b.build();
  };
  K.arms = {}; K.elbows = {};
  for (const t of TOP_STYLES) {
    K.arms[t] = { L: buildArm(1, t), R: buildArm(-1, t) };
    K.elbows[t] = { L: buildElbow(1, t), R: buildElbow(-1, t) };
  }

  /* ===== neck: lathed flare into the collar, leaning slightly forward ===== */
  {
    const b = gbag();
    b.at('skin', gLathe([[0.064, -0.064], [0.059, -0.050], [0.052, -0.030], [0.047, -0.005], [0.044, 0.020], [0.043, 0.042], [0.042, 0.056], [0.038, 0.064]], 10), 0, 0, 0, { rx: -0.06 });
    b.at('skin', gSph(1, 10, 6), 0, -0.052, 0.002, { sc: [0.068, 0.028, 0.062] });
    K.neck = b.build();
  }

  /* ===== face kit: procedural + hero-calibrated feature sets ===== */
  const faceProc = chBuildFaceGeo(FACE_PROC), faceHero = chBuildFaceGeo(FACE_HERO);

  /* ===== head hair styles: shared by procedural rigs (and scaled onto the hero head for new styles) ===== */
  const HRX = 0.108 * 0.97, HRY = 0.108 * 1.10, HRZ = 0.108 * 1.015;
  const hairBuild = (style) => {
    const b = gbag();
    if (style === 'bald') return b.build();
    const hs = (x, y) => {
      const nx = x / HRX, ny = (y - HEAD_CY) / HRY, q = Math.max(0.03, 1 - nx * nx - ny * ny);
      const sz = Math.sqrt(q);
      return { z: 0.004 - HRZ * sz, ry: Math.atan2(-x / (HRX * HRX), sz / HRZ) };
    };
    const lock = (role, x, y, lx, ly, lz, dz, rz, rx2) => {
      const q = hs(x, y);
      b.at(role, gSph(1, 8, 5), x, y, q.z + dz, { sc: [lx, ly, lz], ry: q.ry, rz: rz || 0, rx: rx2 || 0 });
    };
    const shell = (theta, sc, rot) => b.put('hair', xf(new THREE.SphereGeometry(0.108, 18, 12, 0, Math.PI * 2, 0, Math.PI * theta), 0, HEAD_CY, 0.004, { rx: rot, sc }));
    const nape = (sc) => b.at('hair', gSph(1, 12, 8), 0, 0.014, 0.034, { sc: sc || [0.092, 0.086, 0.078] });
    const burns = (w, h) => { for (const sx of [-1, 1]) b.at('hair', gBox(w, h, 0.034), sx * 0.0915, 0.008, 0.010, { ry: -sx * 0.10 }); };
    if (style === 'short') {
      shell(0.58, [0.97, 1.10, 1.015], 0.94); nape(); burns(0.015, 0.060);
      lock('hair', -0.072, 0.086, 0.026, 0.015, 0.013, 0.010, 0.30);
      lock('hair', -0.046, 0.098, 0.030, 0.017, 0.014, 0.010, 0.18);
      lock('hairHi', -0.012, 0.106, 0.032, 0.018, 0.015, 0.010, 0.04);
      lock('hair', 0.022, 0.106, 0.032, 0.018, 0.015, 0.010, -0.10);
      lock('hairHi', 0.052, 0.096, 0.030, 0.017, 0.014, 0.010, -0.26);
      lock('hair', 0.076, 0.080, 0.026, 0.015, 0.013, 0.010, -0.40);
    } else if (style === 'buzz') {
      shell(0.57, [0.955, 1.085, 1.005], 0.92); nape([0.090, 0.082, 0.076]); burns(0.012, 0.038);
    } else if (style === 'long') {
      shell(0.60, [0.975, 1.11, 1.02], 0.96); nape([0.094, 0.088, 0.080]); burns(0.018, 0.082);
      b.put('hair', loftGeo([
        [0.040, 0.088, 0.050, 0.070, 0], [-0.060, 0.100, 0.062, 0.076, 0], [-0.160, 0.100, 0.060, 0.082, 0],
        [-0.260, 0.092, 0.050, 0.086, 0], [-0.340, 0.072, 0.034, 0.088, 0], [-0.380, 0.001, 0.001, 0.088, 0]
      ], 12));
      for (const sx of [-1, 1]) {
        b.at('hair', gSph(1, 8, 6), sx * 0.083, -0.062, 0.020, { sc: [0.022, 0.118, 0.044] });
        lock('hair', sx * 0.076, 0.028, 0.020, 0.105, 0.036, 0.006, -sx * 0.06);   // face-framing strands
      }
      lock('hairHi', -0.030, 0.104, 0.034, 0.016, 0.014, 0.010, 0.22);
      lock('hair', 0.030, 0.104, 0.034, 0.016, 0.014, 0.010, -0.22);
    } else if (style === 'bun') {
      shell(0.58, [0.97, 1.10, 1.015], 0.94); nape(); burns(0.015, 0.062);
      b.at('hair', gSph(0.052, 10, 7), 0, 0.138, 0.076, { sc: [1.0, 0.92, 0.95] });
      b.at('cuff', gTor(0.034, 0.008, 4, 12), 0, 0.108, 0.070, { rx: 1.10 });
      lock('hairHi', -0.026, 0.104, 0.032, 0.014, 0.013, 0.010, 0.18);
    } else if (style === 'mohawk') {
      burns(0.011, 0.055); nape([0.088, 0.078, 0.072]);
      for (let k = 0; k < 9; k++) {
        const y = 0.128 - k * 0.020, z = 0.070 - k * 0.012, h = 0.070 - Math.abs(k - 3) * 0.007;
        b.at('hair', gRbox(0.034, h, 0.030, 0.012), 0, y, z - 0.040, { rx: -0.20 + k * 0.08 });
        if (k % 2 === 0) b.at('hairHi', gRbox(0.024, h * 0.8, 0.014, 0.006), 0, y + 0.004, z - 0.066, { rx: -0.20 + k * 0.08 });
      }
      b.at('hair', gSph(1, 10, 6), 0, 0.030, 0.072, { sc: [0.030, 0.100, 0.020], rx: 0.22 });
    } else if (style === 'quiff') {
      shell(0.56, [0.955, 1.07, 1.0], 0.92); nape([0.090, 0.080, 0.075]); burns(0.012, 0.050);
      for (let k = 0; k < 5; k++) {
        const x = -0.052 + k * 0.026, y = 0.136 + Math.cos(k * 0.7) * 0.012, z = -0.030 - Math.abs(k - 2) * 0.006;
        b.at(k % 2 ? 'hairHi' : 'hair', gSph(1, 8, 6), x, y, z, { sc: [0.024, 0.036, 0.044], rx: -0.70, rz: (k - 2) * 0.14 });
      }
      lock('hair', 0, 0.126, 0.036, 0.030, 0.045, 0.000, 0, -0.65);
    } else if (style === 'afro') {
      {
        shell(0.58, [0.98, 1.10, 1.02], 0.94);
        nape([0.098, 0.090, 0.084]);
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2, ring = k % 3;
          const cx = Math.cos(a) * (0.082 + ring * 0.010), cz = 0.010 + Math.sin(a) * (0.080 + ring * 0.010);
          const cy = 0.078 + (ring === 0 ? 0.028 : ring === 1 ? 0.0 : 0.040);
          b.at(k % 3 === 0 ? 'hairHi' : 'hair', gSph(1, 10, 8), cx, cy, cz, { sc: [0.060, 0.058, 0.060] });
        }
        b.at('hair', gSph(1, 14, 10), 0, 0.150, 0.022, { sc: [0.110, 0.086, 0.106] });
        b.at('hairHi', gSph(1, 10, 8), -0.034, 0.182, 0.010, { sc: [0.058, 0.040, 0.055] });
        b.at('hair', gSph(1, 10, 8), 0.040, 0.176, 0.024, { sc: [0.060, 0.042, 0.056] });
      }
    } else if (style === 'ponytail') {
      shell(0.58, [0.96, 1.08, 1.0], 0.94); nape(); burns(0.014, 0.055);
      b.at('cuff', gTor(0.026, 0.010, 5, 12), 0, 0.122, 0.094, { rx: 0.55 });
      for (let k = 0; k < 6; k++) {
        const t = k / 5;
        b.at(k % 2 ? 'hairHi' : 'hair', gSph(1, 10, 8), 0, 0.128 - t * 0.250, 0.108 + Math.sin(t * 2.5) * 0.055, { sc: [0.038 - t * 0.010, 0.062, 0.040 - t * 0.008], rx: 0.24 + t * 0.22 });
      }
      lock('hairHi', -0.020, 0.108, 0.030, 0.015, 0.013, 0.010, 0.12);
    } else if (style === 'spiky') {
      shell(0.55, [0.955, 1.06, 1.0], 0.92); nape([0.090, 0.080, 0.076]); burns(0.013, 0.048);
      const spikes = [[0, 0.170, 0.010, 0, -0.10], [-0.045, 0.156, 0.000, -0.25, 0.15], [0.045, 0.156, 0.000, 0.25, 0.15], [-0.022, 0.160, -0.052, -0.12, -0.45], [0.024, 0.160, -0.050, 0.12, -0.42], [-0.062, 0.126, 0.040, -0.65, 0.35], [0.062, 0.126, 0.040, 0.65, 0.35], [0, 0.150, 0.062, 0, 0.55]];
      for (let k = 0; k < spikes.length; k++) {
        const sp = spikes[k];
        b.at(k % 2 ? 'hairHi' : 'hair', gCap(0.020, 0.050, 4, 7), sp[0], sp[1], sp[2], { rx: sp[4], rz: sp[3] });
        b.at('hair', gSph(0.020, 7, 5), sp[0], sp[1] + 0.008, sp[2], { sc: [1, 0.8, 1] });
      }
    } else if (style === 'braids') {
      shell(0.58, [0.965, 1.09, 1.01], 0.94); nape(); burns(0.014, 0.055);
      for (const sx of [-1, 1]) {
        for (let k = 0; k < 7; k++) {
          const t = k / 6;
          b.at(k % 2 ? 'hairHi' : 'hair', gSph(1, 8, 6), sx * (0.080 + t * 0.018), 0.040 - t * 0.260, 0.016 - t * 0.030, { sc: [0.021, 0.028, 0.022], rz: sx * (0.22 - k * 0.06), rx: 0.12 });
          b.at(k % 2 ? 'hair' : 'hairHi', gSph(1, 6, 5), sx * (0.088 + t * 0.020), 0.020 - t * 0.240, 0.048 + t * 0.014, { sc: [0.019, 0.026, 0.020], rz: -sx * (0.18 + k * 0.04) });
        }
        b.at('cuff', gTor(0.014, 0.006, 4, 10), sx * 0.100, -0.232, 0.000, { rx: 0.10 });
      }
      b.at('hair', gSph(1, 10, 6), 0.0, -0.020, 0.086, { sc: [0.070, 0.130, 0.030], rx: 0.08 });
      lock('hairHi', -0.030, 0.106, 0.032, 0.015, 0.013, 0.010, 0.18);
    } else if (style === 'bob') {
      /* chin-length bob: full back curtain + face-framing side locks + straight fringe */
      shell(0.60, [0.975, 1.11, 1.02], 0.96); nape([0.096, 0.090, 0.082]); burns(0.016, 0.072);
      b.at('hair', gSph(1, 14, 10), 0, -0.036, 0.034, { sc: [0.118, 0.128, 0.074] });
      b.at('hairHi', gSph(1, 10, 8), 0, 0.020, 0.060, { sc: [0.092, 0.058, 0.055] });
      for (const sx of [-1, 1]) {
        b.at('hair', gSph(1, 10, 8), sx * 0.082, -0.040, 0.004, { sc: [0.034, 0.128, 0.062], rz: sx * 0.05 });
        b.at('hairHi', gSph(1, 8, 6), sx * 0.086, 0.004, -0.020, { sc: [0.018, 0.060, 0.030], rz: sx * 0.08 });
        lock('hair', sx * 0.048, 0.108, 0.036, 0.020, 0.018, 0.012, -sx * 0.18);
      }
      lock('hairHi', 0, 0.112, 0.038, 0.022, 0.018, 0.012, 0);
      for (let k = -2; k <= 2; k++) lock(k % 2 ? 'hairHi' : 'hair', k * 0.021, 0.086 + Math.abs(k) * -0.004, 0.020, 0.030, 0.016, 0.010, -k * 0.07);
    } else if (style === 'curly') {
      /* defined curls: medium volume built from staggered curl clusters around crown, sides and nape */
      shell(0.58, [0.965, 1.085, 1.01], 0.94); nape([0.096, 0.086, 0.080]); burns(0.014, 0.050);
      b.at('hair', gSph(1, 14, 10), 0, 0.105, 0.010, { sc: [0.104, 0.068, 0.100] });
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        b.at(k % 3 === 0 ? 'hairHi' : 'hair', gSph(1, 10, 8), Math.cos(a) * 0.072, 0.118 + Math.sin(k * 1.7) * 0.010, 0.008 + Math.sin(a) * 0.070, { sc: [0.032, 0.030, 0.032] });
      }
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        b.at(k % 3 === 1 ? 'hairHi' : 'hair', gSph(1, 10, 8), Math.cos(a) * 0.086, 0.052 + (k % 2) * 0.012, 0.010 + Math.sin(a) * 0.078, { sc: [0.030, 0.029, 0.030] });
      }
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        b.at(k % 2 ? 'hairHi' : 'hair', gSph(1, 10, 8), Math.cos(a) * 0.078, 0.006, 0.032 + Math.sin(a) * 0.056, { sc: [0.026, 0.026, 0.026] });
      }
      for (const sx of [-1, 1]) lock(sx > 0 ? 'hair' : 'hairHi', sx * 0.052, 0.096, 0.026, 0.024, 0.022, 0.010, -sx * 0.15);
      lock('hairHi', 0, 0.104, 0.028, 0.026, 0.022, 0.010, 0);
    }
    return b.build();
  };
  K.hairs = {};
  for (const st of HAIR_STYLES) K.hairs[st] = hairBuild(st);

  /* scale procedural hair kit onto the taller CC0 hero head (used for new styles / bald handling) */
  K.hairsHero = {};
  {
    const sx = FACE_HERO.rx / FACE_PROC.rx, sy = FACE_HERO.ry / FACE_PROC.ry, sz = FACE_HERO.rz / FACE_PROC.rz;
    const ty = FACE_HERO.cy - FACE_PROC.cy * sy, tz = FACE_HERO.cz;
    const M = new THREE.Matrix4().compose(new THREE.Vector3(0, ty, tz), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
    for (const st of HAIR_STYLES) {
      const src = K.hairs[st], dst = {};
      for (const role in src) { const g = src[role].clone(); g.applyMatrix4(M); g.computeBoundingSphere(); dst[role] = g; }
      K.hairsHero[st] = dst;
    }
  }

  /* ===== headphones / accessories ===== */
  {
    const b = gbag();
    for (const sx of [-1, 1]) {
      b.at('hpBand', gTor(0.036, 0.011, 5, 12), sx * 0.103, -0.002, 0.006, { ry: Math.PI / 2 });
      b.at('hpBand', gCyl(0.044, 0.044, 0.020, 12), sx * 0.115, -0.002, 0.006, { rz: Math.PI / 2 });
      b.at('hpTrim', gCyl(0.036, 0.036, 0.007, 10), sx * 0.126, -0.002, 0.006, { rz: Math.PI / 2 });
      b.at('hpTrim', gTor(0.030, 0.0045, 4, 10), sx * 0.130, -0.002, 0.006, { ry: Math.PI / 2 });
      b.at('hpTrim', gBox(0.008, 0.050, 0.012), sx * 0.112, 0.036, 0.006, { rz: -sx * 0.14 });
    }
    b.at('hpTrim', gTor(0.114, 0.011, 4, 18, Math.PI), 0, 0.040, 0.004);
    b.at('hpBand', gTor(0.107, 0.006, 4, 12, Math.PI * 0.55), 0, 0.042, 0.004, { rz: Math.PI * 0.225 });
    K.headphones = b.build();
  }

  /* ===== procedural hands: closed sculpted fists shared with the CC0 hero fist cover =====
     chHeroFistBuild authors the detailed 3-phalanx curled fingers, wrapped thumb, knuckles, tendons and tapered wrist in
     hand-local space (+y toward the forearm, -y toward the fingertips, -z front, thickness along x). `bare` skips the
     extra hero sleeve cuff, so the procedural forearm's own ribbed cuff / tapered wrist stays the only cuff. */
  const handKit = (side) => {
    const hg = chHeroFistBuild(side, null, { bare: true, cast: false });
    const out = {};
    for (let i = 0; i < hg.children.length; i++) {
      const m = hg.children[i]; if (!m.isMesh) continue;
      const slot = m.userData.fistSlot || 'skin';
      const role = slot === 'skin_shade' ? 'skinDk' : (slot === 'skin_light' ? 'skinHi' : 'skin');
      out[role] = m.geometry;
    }
    return out;
  };
  K.handL = handKit('L');
  K.handR = handKit('R');
  K.acc = chBuildAccGeo();
  K.faceProc = faceProc; K.faceHero = faceHero;

  CH_GEO.kit = K;
  return K;
}

/* ---------- build one character instance from the cached kit ---------- */
function chAdd(group, geoMap, MK, cast) {
  for (const role in geoMap) {
    const key = 'm' + role[0].toUpperCase() + role.slice(1);
    const mm = MK[key];
    if (!mm) continue;
    const ms = new THREE.Mesh(geoMap[role], mm);
    ms.castShadow = typeof cast === 'function' ? !!cast(role) : cast !== false;
    ms.receiveShadow = true;
    group.add(ms);
  }
}
/* variant mesh controller: swap cached geometry kits on a rig part without rebuilding the rig */
function chAddVariant(group, variants, MK, cast) {
  const holder = new THREE.Group(); group.add(holder);
  const ctl = {
    cur: null, holder,
    set(v) {
      if (v === ctl.cur) return ctl;
      ctl.cur = v;
      for (let i = holder.children.length - 1; i >= 0; i--) holder.remove(holder.children[i]);
      chAdd(holder, (variants && variants[v]) || {}, MK, cast);
      return ctl;
    }
  };
  return ctl;
}
/* every character built so far (self, remotes, bots, customizer, cutscene) — part_22 asks this list to put the
   FiiO FT1 GLB on heads that already existed before the model finished loading */
const CH_REG = new Set();
/* Worn-headphones GLB (part_22 'headphones'): added as a plain child of the headphone group (head-local coords, the
   head group already carries the body-type scale). The character head is wider than a real one, so the FT1 is stretched
   in X (X 1.62 / Y 1.12 / Z 1.25) to put the pads at the temples instead of inside the skull. Procedural kit stays as fallback. */
const CH_HP22 = { sx: 1.62, sy: 1.12, sz: 1.25, y: -0.02, z: 0.006 };
function chHeadphonesModel(g) {
  const K = g.userData.lookKit; if (!K || !K.headphones) return;
  const hp = K.headphones, H = g.userData.hero, M = (typeof window !== 'undefined') ? window.__models22 : null;
  if (!hp.userData.hpProc) hp.userData.hpProc = hp.children.slice();
  if (!M || typeof M.clone !== 'function' || !M.isReady('headphones')) return;
  let m = hp.userData.hpModel;
  if (!m) {
    m = M.clone('headphones'); if (!m) return;
    m.name = 'HeadphonesModel22';
    m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    hp.userData.hpModel = m;
  }
  m.visible = true;
  for (const c of hp.userData.hpProc) c.visible = false;
  /* skinned hero: parent the FiiO to an anchor on the CC0 head bone so it follows the skinned head;
     procedural characters keep it on the head group (original stretched fit). */
  const onHero = !!(H && H.hpAnchor), target = onHero ? H.hpAnchor : hp;
  if (m.parent !== target) {
    if (m.parent) m.parent.remove(m);
    if (onHero) { m.scale.set(HERO_HP.sx, HERO_HP.sy, HERO_HP.sz); m.position.set(0, HERO_HP.y, HERO_HP.z); }
    else { m.scale.set(CH_HP22.sx, CH_HP22.sy, CH_HP22.sz); m.position.set(0, CH_HP22.y, CH_HP22.z); }
    m.rotation.y = Math.PI;                       // GLB front is +Z, characters face -Z
    target.add(m);
  }
  if (onHero) { H.hpModel = m; H.hpAnchor.visible = !!(H.look && H.look.headphones) && !!H.headVisible; }
}
function chHeadphonesAttachAll() { CH_REG.forEach(g => { try { chHeadphonesModel(g); } catch (e) { } }); }

/* ---------- CC0 hero skinned character (vendor/hero_cc0.glb -> window.__HERO_GLB_B64) ----------
   Parsed once during the loader prewarm and cached as a prototype. Each character gets a skinned clone
   (cloneSkinned: cloned bone hierarchy + new Skeleton sharing boneInverses, meshes rebound) shown on top of the
   procedural rig. The procedural rig stays as an invisible controller: poseCharacter() keeps writing its 17 pivot
   rotations and a per-frame sync copies them onto the matching CC0 bones (arms trimmed for the baked 12 deg
   A-pose), so all POSE_CLIPS / cutscenes / weapons keep driving the skinned model unchanged.
   Look swaps (hair/top/bottom/shoes/cap/glasses/belt) toggle the 14 named part nodes; colours remap the 12 flat
   material slots through a per-colour-tuple shared material kit. Missing/broken GLB => procedural body stays. */
const HERO = { ready: false, failed: false, loading: null, proto: null, meshCount: 0 };
const HERO_CHARS = new Set();
const HERO_PART_NAMES = ['acc_belt', 'bottom_jeans', 'bottom_shorts', 'cap', 'glasses', 'hair_bun', 'hair_long', 'hair_mohawk', 'hair_short', 'shoes_canvas', 'shoes_sneakers', 'top_hoodie', 'top_jacket', 'top_tshirt'];
const HERO_HEAD_PARTS = { hair_short: 1, hair_bun: 1, hair_long: 1, hair_mohawk: 1, cap: 1, glasses: 1 };
const HERO_HAIR_NODE = { short: 'hair_short', buzz: 'hair_short', bun: 'hair_bun', long: 'hair_long', mohawk: 'hair_mohawk', quiff: 'hair_short', afro: 'hair_bun', ponytail: 'hair_long', spiky: 'hair_short', braids: 'hair_long', bob: 'hair_long', curly: 'hair_bun', bald: 'hair_short', afro_short: 'hair_bun', afro_medium: 'hair_bun' };
const HERO_CLASSIC_HAIR = { short: 1, buzz: 1, long: 1, bun: 1, mohawk: 1 };
const HERO_TOP_NODE = { tee: 'top_tshirt', tshirt: 'top_tshirt', hoodie: 'top_hoodie', jacket: 'top_jacket', tank: 'top_tshirt', polo: 'top_tshirt', flannel: 'top_jacket' };
const HERO_BOTTOM_NODE = { jeans: 'bottom_jeans', shorts: 'bottom_shorts', cargo: 'bottom_jeans', joggers: 'bottom_jeans' };
const HERO_SHOE_NODE = { sneakers: 'shoes_sneakers', canvas: 'shoes_canvas', boots: 'shoes_sneakers', sandals: 'shoes_canvas' };
/* pose adapter trims: CC0 rest pose already has arms 12 deg out (procedural base armLz is +0.10) */
const HERO_POSE = { armZ: 0.10, foreX: 0.94 };
/* FiiO headphones model anchor on the CC0 head bone (bone world y 1.563 / z -0.042; head centre ~1.66 / -0.042) */
const HERO_HP = { ax: 0, ay: 0.072, az: 0, x: 0, y: -0.02, z: 0.006, sx: 1.86, sy: 1.16, sz: 1.30 };
const HERO_MAT_KIT = new Map();
function chHeroMat(o) {
  const m = new THREE.MeshStandardMaterial(o);
  m.envMapIntensity = (o.envMapIntensity != null) ? o.envMapIntensity : ((o.metalness || 0) > 0.5 ? 1.25 : 0.6);
  m.userData.sharedMat = true;
  return m;
}
function chHeroMatKit(skin, shirt, pants, shoes, hair, eye, pattern) {
  pattern = pattern || 'solid';
  const key = skin + '|' + shirt + '|' + pants + '|' + shoes + '|' + hair + '|' + eye + '|' + pattern;
  let K = HERO_MAT_KIT.get(key);
  if (K) return K;
  const mix = (h, t, k) => new THREE.Color(h).lerp(new THREE.Color(t), k).getHex();
  const fb = (typeof fabricBump !== 'undefined' && fabricBump) || null;
  const clothOpts = fb ? { roughness: 0.86, metalness: 0, bumpMap: fb, bumpScale: 0.0021 } : { roughness: 0.86, metalness: 0 };
  const clothOpts2 = fb ? { roughness: 0.84, metalness: 0, bumpMap: fb, bumpScale: 0.0017 } : { roughness: 0.84, metalness: 0 };
  /* skin colours are authored as sRGB hex values; convert to linear so they read as real warm skin under the
     brighter room light rig instead of washing out pale/cream */
  const slin = (h) => new THREE.Color(h).convertSRGBToLinear();
  K = {
    _key: key,
    skin: chHeroMat({ color: slin(skin), roughness: 0.62, metalness: 0, envMapIntensity: 0.32 }),
    skin_shade: chHeroMat({ color: slin(mix(skin, 0x4a2a18, 0.30)), roughness: 0.68, metalness: 0, envMapIntensity: 0.26 }),
    skin_light: chHeroMat({ color: slin(mix(skin, 0xffe6cf, 0.16)), roughness: 0.46, metalness: 0, envMapIntensity: 0.28 }),
    hair: chHeroMat({ color: hair, roughness: 0.70, metalness: 0 }),
    outfit_primary: chHeroMat(Object.assign({ color: shirt }, clothOpts, chPatternMap(pattern) ? { map: chPatternMap(pattern) } : {})),
    outfit_secondary: chHeroMat(Object.assign({ color: mix(shirt, 0xd9d4c8, 0.72) }, clothOpts2)),
    pants: chHeroMat({ color: pants, roughness: 0.86, metalness: 0 }),
    shoes: chHeroMat({ color: shoes, roughness: 0.42, metalness: 0.02 }),
    accent: chHeroMat({ color: 0xc9a24a, roughness: 0.32, metalness: 0.90 }),
    eyes: chHeroMat({ color: eye, roughness: 0.12, metalness: 0, envMapIntensity: 0.9 }),
    eye_white: chHeroMat({ color: 0xf3efe8, roughness: 0.22, metalness: 0 }),
    pupil: chHeroMat({ color: 0x0b0908, roughness: 0.10, metalness: 0 }),
    lips: chHeroMat({ color: mix(skin, 0x9a4a44, 0.55), roughness: 0.56, metalness: 0 }),
    soles: chHeroMat({ color: 0xe8e6e0, roughness: 0.72, metalness: 0 }),
    stubble: chHeroMat({ color: slin(mix(skin, hair, 0.32)), roughness: 0.90, metalness: 0 }),
    frame: chHeroMat({ color: 0x17181f, roughness: 0.22, metalness: 0.85 }),
    lens: chHeroMat({ color: 0x9ec0de, roughness: 0.06, metalness: 0.05, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.1 }),
    shade: chHeroMat({ color: 0x0c0d12, roughness: 0.08, metalness: 0.35, envMapIntensity: 1.3 }),
    bandana: chHeroMat(Object.assign({ color: 0xb83232, roughness: 0.88, metalness: 0 }, clothOpts2)),
    hat: chHeroMat(Object.assign({ color: 0x23262f, roughness: 0.88, metalness: 0, side: THREE.DoubleSide }, clothOpts2))
  };
  HERO_MAT_KIT.set(key, K);
  return K;
}
const HERO_ROLE_SLOT = {
  skin: 'skin', skinDk: 'skin_shade', skinHi: 'skin_light', hair: 'hair', hairHi: 'hair', iris: 'eyes', white: 'eye_white',
  dark: 'pupil', lip: 'lips', lipDk: 'lips', stubble: 'stubble', frame: 'frame', lens: 'lens', shade: 'shade', buckle: 'accent',
  bandana: 'bandana', shirt: 'outfit_primary', shirtDk: 'outfit_secondary', cuff: 'outfit_secondary', hat: 'hat'
};
/* ---------- closed-fist mitten covers for the CC0 open hands ----------
   The CC0 hand is a flat open mitten (thumb, no finger bones) so it cannot be curled in the rig. Instead the hand
   bone is scaled down (HERO_FIST.scale) so the open hand collapses to a short stump at the wrist (all hand verts
   are ~100% hand-weighted, the few blend verts sit at the wrist under the cuff), and a stylised closed-fist cover
   mitten is attached to the same bone, counter-scaled by 1/scale so it stays real size. Geometry is authored in
   hand-bone local space at rest (all hero bones have identity rest rotation = model axes; +x is the character's
   left, -y runs down the arm toward the fingertips, -z is front), mirrored in x for the right hand. The same
   builder feeds the third-person skinned hero bones (part_05 chHeroAttach) and the first-person arm mini rigs
   (part_06 fpHeroMakeArmInstance), so both show the identical fist. Materials come from the shared per-look kit:
   'skin' for the fist, 'outfit_primary' for the wrist cuff. */
const HERO_FIST = { scale: 0.48 };
/* Rebuilt sculpted hand (used by both the FP arm mini-rigs and third-person hero clones).
   Human-scale proportions: ~8.5 cm knuckle width, ~4.3 cm hand thickness, 3-phalanx fingers that curl into the
   palm (tight relaxed fist by default, or a slightly more open wrap-around cylinder grip with opts.grip for the
   first-person weapon hand), thenar/hypothenar pads, dorsal tendons + knuckle creases, wrapped thumb with nail,
   tapered wrist overlapping the forearm, and a ribbed sleeve cuff that hides the collapsed CC0 wrist. All pieces
   are baked per material into merged geometries so a hand stays at 3-4 draw calls. */
function chHeroFistBuild(side, MK, opts) {
  const g = new THREE.Group(); g.name = 'HeroFist' + side;
  const sx = side === 'L' ? 1 : -1;
  const cast = !(opts && opts.cast === false);
  const grip = !!(opts && opts.grip);
  const mats = {
    skin: (MK && MK.skin) || null,
    skin_shade: (MK && MK.skin_shade) || (MK && MK.skin) || null,
    skin_light: (MK && MK.skin_light) || (MK && MK.skin) || null,
    outfit_primary: (MK && (MK.outfit_primary || MK.outfit_secondary)) || null
  };
  const buckets = { skin: [], skin_shade: [], skin_light: [], outfit_primary: [] };
  const tmp = new THREE.Group(); tmp.name = 'fistTmp';
  const X = sx * 0.010, PI = Math.PI;
  const bare = !!(opts && opts.bare);
  const put = (geo, slot, x, y, z, o) => {
    const op = Object.assign({ parent: tmp, cast: false, recv: false }, o || {});
    const m = mesh(geo, null, x, y, z, op);
    m.userData._slot = slot; m.userData._geo = geo; return m;
  };
  /* ---------- sleeve cuff (ribbed knit tube + hem) — skipped on bare-arm (tee) first-person hands ---------- */
  if (!bare) {
    put(gCyl(0.042, 0.050, 0.105, 24), 'outfit_primary', X, 0.032, 0.002, { sc: [0.95, 1, 1.16] });
    for (let i = 0; i < 3; i++) {
      put(gTor(0.048 - i * 0.0018, 0.0054, 8, 24), 'outfit_primary', X, 0.058 - i * 0.026, 0.002, { rx: PI / 2, sc: [0.95, 1, 1.16], cast: false });
    }
    put(gTor(0.0495, 0.0085, 8, 24), 'outfit_primary', X, -0.020, 0.002, { rx: PI / 2, sc: [0.95, 1, 1.16] });
    put(gTor(0.039, 0.0058, 8, 22), 'skin_shade', X, -0.027, 0.002, { rx: PI / 2, sc: [0.95, 1, 1.16], cast: false });
  }
  /* ---------- tapered wrist + seamless forearm overlap ---------- */
  put(gCyl(0.030, 0.034, 0.060, 22), 'skin', X, -0.010, 0.002, { sc: [0.90, 1, 1.14] });
  put(gSph(0.032, 18, 12), 'skin', X, -0.006, 0.002, { sc: [0.82, 0.55, 0.98] });
  put(gSph(0.0135, 12, 10), 'skin', X + sx * 0.005, 0.008, 0.031, { sc: [0.85, 1.15, 0.72], cast: false });   // ulna head
  /* ---------- palm / back of hand ---------- */
  const palmG = gRbox(0.043, 0.074, 0.082, 0.017); palmG.translate(0, -0.060, 0.002);
  put(palmG, 'skin', X + sx * 0.0005, 0, 0, { cast: cast });
  // thenar (thumb-side front) + hypothenar (pinky-side) palm pads
  put(gSph(0.021, 16, 12), 'skin', X - sx * 0.010, -0.040, -0.031, { sc: [0.72, 1.25, 0.88] });
  put(gSph(0.019, 16, 12), 'skin', X - sx * 0.009, -0.044, 0.035, { sc: [0.68, 1.18, 0.82] });
  // heel of the hand + outer edge pad (squared "karate" side)
  put(gSph(0.023, 16, 12), 'skin', X + sx * 0.003, -0.034, -0.034, { sc: [0.82, 1.12, 0.88] });
  put(gSph(0.021, 16, 12), 'skin', X + sx * 0.005, -0.040, 0.036, { sc: [0.78, 1.08, 0.84] });
  // fanning dorsal tendon ridges from wrist toward the four knuckles
  const zs = [-0.0305, -0.0102, 0.0102, 0.0305];
  const fr = [0.0092, 0.0100, 0.0094, 0.0084];
  for (let i = 0; i < 4; i++) {
    put(gCap(0.0042, 0.042, 5, 12), 'skin', X + sx * 0.0205, -0.052, zs[i], { sc: [0.58, 1, 1], rz: sx * (-0.04 + i * 0.018) });
  }
  /* ---------- curled fingers: knuckle -> proximal -> PIP -> middle -> DIP -> distal tucked in ---------- */
  const curl = grip ? 0.40 : 0.22, pipA = grip ? 1.22 : 1.34, dipA = grip ? 0.88 : 0.98;
  for (let i = 0; i < 4; i++) {
    const z = zs[i], r = fr[i];
    const len1 = i === 3 ? 0.026 : (i === 0 ? 0.030 : 0.033);
    const len2 = i === 3 ? 0.022 : (i === 0 ? 0.025 : 0.027);
    const len3 = i === 3 ? 0.017 : 0.020;
    // knuckle pad (MCP) proud of the back of the hand + shaded skin fold
    put(gSph(r * 1.32, 16, 12), 'skin', X + sx * 0.0195, -0.083, z, { sc: [1.0, 0.98, 1.06] });
    put(gSph(r * 0.92, 14, 10), 'skin_shade', X + sx * 0.0245, -0.080, z, { sc: [0.42, 0.76, 0.92], cast: false });
    const chain = new THREE.Group(); chain.position.set(X + sx * 0.0065, -0.086, z); tmp.add(chain);
    const addSeg = (parent, ang, len, rad, slot) => {
      const grp = new THREE.Group(); grp.rotation.z = ang; parent.add(grp);
      put(gCap(rad, Math.max(0.006, len - rad * 1.18), 6, 16), slot, 0, -len / 2, 0, { parent: grp, cast: cast });
      const end = new THREE.Group(); end.position.set(0, -len, 0); grp.add(end);
      return end;
    };
    let node = addSeg(chain, -sx * curl, len1, r, 'skin');
    put(gSph(r * 1.02, 14, 10), 'skin_shade', 0, 0, 0, { parent: node, sc: [1.02, 0.82, 1.05], cast: false });
    put(gTor(r * 0.72, 0.0018, 6, 16), 'skin_shade', 0, 0.001, 0, { parent: node, rx: PI / 2, cast: false });
    node = addSeg(node, -sx * pipA, len2, r * 0.96, 'skin');
    put(gSph(r * 0.96, 14, 10), 'skin', 0, 0, 0, { parent: node, sc: [1.0, 0.92, 1.02], cast: false });
    put(gTor(r * 0.68, 0.0016, 6, 16), 'skin_shade', 0, 0.001, 0, { parent: node, rx: PI / 2, cast: false });
    node = addSeg(node, -sx * dipA, len3, r * 0.90, 'skin');
    put(gSph(r * 0.88, 12, 10), 'skin', 0, 0, 0, { parent: node, sc: [1.06, 0.9, 1.0], cast: false });
    put(gSph(r * 0.63, 12, 8), 'skin_light', sx * r * 0.62, -len3 * 0.58, 0, { parent: node, sc: [0.34, 0.95, 0.82], cast: false }); // fingernail
  }
  /* ---------- thumb wrapping across the curled fingers (thenar + 3 phalanges + nail) ---------- */
  put(gSph(0.021, 16, 12), 'skin', X - sx * 0.012, -0.036, -0.034, { sc: [0.76, 1.18, 0.94] });
  const thumb = new THREE.Group(); thumb.position.set(X + sx * 0.004, -0.044, -0.048); thumb.rotation.set(-0.44, 0, -sx * 0.26); tmp.add(thumb);
  put(gCap(0.0116, 0.027, 6, 16), 'skin', 0, -0.0195, 0, { parent: thumb, cast: cast });
  const th1 = new THREE.Group(); th1.position.set(0, -0.038, 0); thumb.add(th1);
  put(gSph(0.0114, 14, 10), 'skin_shade', 0, 0, 0, { parent: th1, sc: [1.02, 0.85, 1.02], cast: false });
  th1.rotation.set(grip ? -0.48 : -0.60, 0, -sx * (grip ? 0.96 : 0.88));
  put(gCap(0.0102, 0.021, 6, 16), 'skin', 0, -0.016, 0, { parent: th1, cast: cast });
  const th2 = new THREE.Group(); th2.position.set(0, -0.031, 0); th1.add(th2);
  put(gSph(0.0100, 14, 10), 'skin_shade', 0, 0, 0, { parent: th2, sc: [1.02, 0.85, 1.02], cast: false });
  th2.rotation.set(grip ? -0.20 : -0.28, 0, -sx * 0.32);
  put(gCap(0.0090, 0.014, 6, 16), 'skin', 0, -0.011, 0, { parent: th2, cast: cast });
  put(gSph(0.0072, 12, 10), 'skin_light', 0, -0.020, sx * 0.0062, { parent: th2, sc: [0.82, 1.05, 0.36], cast: false });
  /* ---------- bake all pieces into merged per-slot geometries (3-4 draw calls per fist) ---------- */
  tmp.updateMatrixWorld(true);
  tmp.traverse(o => {
    if (!o.isMesh) return;
    const slot = o.userData._slot || 'skin';
    const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
    (buckets[slot] || buckets.skin).push(geo);
    if (o.userData._geo && o.userData._geo !== o.geometry) { try { o.userData._geo.dispose(); } catch (e) { } }
  });
  for (const slot of ['skin', 'skin_shade', 'skin_light', 'outfit_primary']) {
    const list = buckets[slot]; if (!list.length) continue;
    const geo = mergeGeos(list); geo.computeBoundingSphere();
    const mat = mats[slot] || mats.skin;
    const m = new THREE.Mesh(geo, mat);
    m.name = 'HeroFistMesh_' + slot;
    m.castShadow = cast; m.receiveShadow = cast; m.frustumCulled = false;
    m.userData.fistSlot = slot;
    g.add(m);
  }
  return g;
}
/* Clean custom first-person forearm/fist sleeve (replaces the old cropped CC0 arm sleeve). Authored in the
   same hand-bone local space as chHeroFistBuild: +y runs from the wrist back toward the shoulder. It extends
   far past the camera so no cut end can ever swing into view during punch/swing clips; bare skin for tee,
   clean fitted fabric sleeve + cuff for hoodie/jacket. */
function chHeroForearmBuild(side, MK, opts) {
  const g = new THREE.Group(); g.name = 'HeroForearm' + side;
  const sx = side === 'L' ? 1 : -1;
  const bare = !!(opts && opts.bare);
  const mats = bare ? { skin: (MK && MK.skin) || null } : { outfit_primary: (MK && (MK.outfit_primary || MK.outfit_secondary)) || null };
  const buckets = { skin: [], outfit_primary: [] };
  const X = sx * 0.010;
  const push = (geo, slot, x, y, z, o) => { xf(geo, x, y, z, o || {}); (buckets[slot] || buckets.skin).push(geo); };
  if (bare) {
    // seamless bare forearm: starts inside the tapered wrist, swells at the brachioradialis belly, tapers toward the
    // elbow and runs far behind the camera with a closed rounded cap so no cut-off end can swing into view
    const pts = [[0.027, -0.016], [0.0305, 0.002], [0.0325, 0.028], [0.0370, 0.078], [0.0415, 0.150],
      [0.0455, 0.245], [0.0470, 0.340], [0.0460, 0.470], [0.0435, 0.700], [0.0420, 1.000],
      [0.0410, 1.450], [0.0395, 1.900], [0.0360, 2.150], [0.0200, 2.230], [0.001, 2.250]];
    push(gLathe(pts, 24), 'skin', X, 0, 0.002, { sc: [0.94, 1, 1.17] });
    // soft wrist crease + ulna head bump (visible from the player's viewpoint)
    const cr = gTor(0.0312, 0.0020, 6, 20); push(cr, 'skin', X, 0.022, 0.002, { rx: Math.PI / 2, sc: [0.94, 1, 1.17] });
    const ul = gSph(0.014, 12, 10); push(ul, 'skin', X + sx * 0.006, 0.012, 0.032, { sc: [0.85, 1.15, 0.72] });
  } else {
    // fitted hoodie / jacket sleeve: overlaps the ribbed knit cuff, soft elbow folds, closed far-behind-camera end
    const pts = [[0.047, 0.030], [0.050, 0.060], [0.053, 0.115], [0.0555, 0.220], [0.0570, 0.360],
      [0.0585, 0.560], [0.0590, 0.800], [0.0585, 1.100], [0.0570, 1.500], [0.0555, 1.900],
      [0.0520, 2.130], [0.0300, 2.220], [0.001, 2.250]];
    push(gLathe(pts, 24), 'outfit_primary', X, 0, 0.002, { sc: [0.95, 1, 1.16] });
    for (const yy of [0.520, 0.690, 0.880]) {
      const fr = gTor(0.0582, 0.0024, 6, 22); push(fr, 'outfit_primary', X, yy, 0.002, { rx: Math.PI / 2, sc: [0.95, 1, 1.16] });
    }
    const hem = gTor(0.0505, 0.0055, 7, 22); push(hem, 'outfit_primary', X, 0.062, 0.002, { rx: Math.PI / 2, sc: [0.95, 1, 1.16] });
  }
  for (const slot of ['skin', 'outfit_primary']) {
    const list = buckets[slot]; if (!list.length) continue;
    const geo = mergeGeos(list); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mats[slot] || mats.skin);
    m.name = 'HeroForearmMesh_' + slot;
    m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false;
    m.userData.fistSlot = slot; m.userData.fpSlot = slot;
    g.add(m);
  }
  return g;
}
/* attach the shrink + fist cover to the two hand bones of a skinned hero clone */
function chHeroFistsAttach(H, MK) {
  H.fists = [];
  for (const side of ['L', 'R']) {
    const bone = H.bones['hand' + side]; if (!bone) continue;
    bone.scale.multiplyScalar(HERO_FIST.scale);
    const cov = chHeroFistBuild(side, MK, { cast: true });
    cov.scale.setScalar(1 / HERO_FIST.scale);
    bone.add(cov);
    cov.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      H.meshes.push({ mesh: o, part: '', slot: o.userData.fistSlot || 'skin', fist: true });
    });
    H.fists.push(cov);
  }
}
/* r147 has no SkeletonUtils: clone the hierarchy, then rebind every SkinnedMesh to a Skeleton built from the
   matching cloned bones (same boneInverses, same bindMatrix). Geometry and boneInverses are shared with the proto. */
function chHeroCloneSkinned(src) {
  const srcMeshes = [], srcBones = [];
  src.traverse(o => { if (o.isSkinnedMesh) srcMeshes.push(o); if (o.isBone) srcBones.push(o); });
  const clone = src.clone(true);
  const dstMeshes = [], dstBones = [], dstByName = {};
  clone.traverse(o => { if (o.isSkinnedMesh) dstMeshes.push(o); if (o.isBone) { dstBones.push(o); if (!(o.name in dstByName)) dstByName[o.name] = o; } });
  for (let i = 0; i < srcMeshes.length; i++) {
    const sm = srcMeshes[i], dm = dstMeshes[i], sk = sm.skeleton;
    if (!dm || !sk) continue;
    const bones = new Array(sk.bones.length);
    for (let b = 0; b < sk.bones.length; b++) {
      const sb = sk.bones[b];
      bones[b] = dstByName[sb.name] || dstBones[srcBones.indexOf(sb)] || dstBones[b];
    }
    dm.bind(new THREE.Skeleton(bones, sk.boneInverses), sm.bindMatrix ? new THREE.Matrix4().copy(sm.bindMatrix) : new THREE.Matrix4());
  }
  return clone;
}
const HERO_SYNC_PAIRS = [['pelvis', 'pelvis'], ['torso', 'torso'], ['neck', 'neck'], ['head', 'head'], ['armL', 'armL'], ['armR', 'armR'], ['forearmL', 'forearmL'], ['forearmR', 'forearmR'], ['handL', 'handL'], ['handR', 'handR'], ['legL', 'legL'], ['legR', 'legR'], ['kneeL', 'kneeL'], ['kneeR', 'kneeR']];
/* copy the procedural controller's pivot euler rotations onto the skinned bone hierarchy (same channel semantics) */
function chHeroSync(g) {
  const ud = g.userData, H = ud.hero, P = ud.parts; if (!H || !P) return;
  const B = H.bones;
  for (let i = 0; i < HERO_SYNC_PAIRS.length; i++) {
    const gp = P[HERO_SYNC_PAIRS[i][0]], bo = B[HERO_SYNC_PAIRS[i][1]];
    if (!gp || !bo) continue;
    bo.rotation.x = gp.rotation.x; bo.rotation.y = gp.rotation.y; bo.rotation.z = gp.rotation.z;
  }
  if (B.armL) B.armL.rotation.z -= HERO_POSE.armZ;
  if (B.armR) B.armR.rotation.z += HERO_POSE.armZ;
  if (B.forearmL) B.forearmL.rotation.x *= HERO_POSE.foreX;
  if (B.forearmR) B.forearmR.rotation.x *= HERO_POSE.foreX;
}
function chHeroOverlayCtl(H, parent, variants, MK, cast) {
  const holder = new THREE.Group(); parent.add(holder);
  const ctl = {
    cur: null, holder,
    set(v) {
      if (v === ctl.cur) return ctl;
      ctl.cur = v;
      for (let i = holder.children.length - 1; i >= 0; i--) {
        const ch = holder.children[i]; holder.remove(ch);
        for (let j = H.meshes.length - 1; j >= 0; j--) if (H.meshes[j].mesh === ch) H.meshes.splice(j, 1);
      }
      const gm = (variants && variants[v]) || {};
      for (const role in gm) {
        const slot = HERO_ROLE_SLOT[role] || role, m = MK[slot]; if (!m) continue;
        const ms = new THREE.Mesh(gm[role], m);
        ms.castShadow = !!cast; ms.receiveShadow = true; ms.frustumCulled = false;
        holder.add(ms); H.meshes.push({ mesh: ms, part: '', slot, overlay: true });
      }
      return ctl;
    }
  };
  return ctl;
}
function chHeroOverlaySingle(H, parent, geoMap, MK, cast) {
  const holder = new THREE.Group(); parent.add(holder);
  for (const role in geoMap) {
    const slot = HERO_ROLE_SLOT[role] || role, m = MK[slot]; if (!m) continue;
    const ms = new THREE.Mesh(geoMap[role], m);
    ms.castShadow = !!cast; ms.receiveShadow = true; ms.frustumCulled = false;
    holder.add(ms); H.meshes.push({ mesh: ms, part: '', slot, overlay: true });
  }
  holder.visible = false;
  return holder;
}
/* layered face + hair + headwear overlay for the skinned CC0 hero (base GLB head only carries flat eye/lip cards) */
function chHeroBuildOverlay(H, K, MK) {
  const F = K.faceHero, A = K.acc, B = H.bones;
  const o = { bySlot: {}, headHolders: [] };
  if (!B.head) return o;
  const addCtl = (slot, variants, cast) => { const c = chHeroOverlayCtl(H, B.head, variants, MK, cast); o[slot] = c; o.headHolders.push(c.holder); };
  const addVar = (slot, geoMap, cast, parent) => {
    const holder = chHeroOverlaySingle(H, parent || B.head, geoMap, MK, cast);
    o[slot] = holder; if (!parent || parent === B.head) o.headHolders.push(holder);
  };
  addCtl('eyes', F.eyes, false);
  addCtl('brows', F.brows, false);
  addCtl('mouth', F.mouth, false);
  addCtl('beards', F.beards, false);
  addCtl('glasses', F.glasses, false);
  addCtl('hats', F.hats, true);
  addCtl('hair', K.hairsHero, true);
  addVar('earrings', F.acc.earrings, false);
  addVar('bandana', F.acc.bandana, false);
  addVar('mask', F.acc.mask, false);
  if (B.torso) {
    addVar('chain', A.chain, false, B.torso); if (o.chain) { o.chain.position.set(0, 0.004, -0.036); o.chain.scale.setScalar(1.0); }
    addVar('backpack', A.backpack, true, B.torso); if (o.backpack) { o.backpack.position.set(0, 0.004, -0.036); o.backpack.scale.setScalar(1.0); }
  }
  if (B.forearmL) { addVar('watch', A.watch, false, B.forearmL); if (o.watch) { o.watch.position.set(0, 0.006, 0.006); o.watch.scale.setScalar(1.04); } }
  return o;
}
function chHeroApplyLook(g, look) {
  const ud = g.userData, H = ud.hero; if (!H) return;
  const raw = look || {};
  const L = sanitizeLook(raw);
  const MK = chHeroMatKit(L.skin, L.shirt, L.pants, L.shoes, L.hair, L.eye, L.pattern);
  if (H.matKey !== MK._key) {
    H.matKey = MK._key;
    for (let i = 0; i < H.meshes.length; i++) {
      const it = H.meshes[i], m = MK[it.slot];
      if (m && it.mesh.material !== m) it.mesh.material = m;
    }
  }
  const hsRaw = String(L.hairStyle || 'short');
  const hsKey = HERO_HAIR_NODE[hsRaw] ? hsRaw : 'short';
  const overlayHair = !HERO_CLASSIC_HAIR[hsKey] && hsKey !== 'bald';
  const longSleeve = false;
  const hairNode = overlayHair || hsKey === 'bald' ? 'hair_short' : HERO_HAIR_NODE[hsKey];
  const topNode = HERO_TOP_NODE[L.top] || HERO_TOP_NODE.tee;
  const bottomNode = HERO_BOTTOM_NODE[L.bottom] || HERO_BOTTOM_NODE.jeans;
  const shoeNode = HERO_SHOE_NODE[L.shoeStyle] || HERO_SHOE_NODE.sneakers;
  const hv = !!H.headVisible;
  for (const nm in H.parts) {
    let v;
    if (HERO_HEAD_PARTS[nm]) {
      if (!hv) v = false;
      else if (nm === 'cap' || nm === 'glasses') v = false;          // overlays handle headwear / eyewear on the hero
      else v = nm === hairNode;
    } else if (nm === 'acc_belt') v = L.belt !== false;
    else v = nm === topNode || nm === bottomNode || nm === shoeNode;
    H.parts[nm].visible = v;
  }
  /* GLB baked face cards are replaced by the layered overlay; new hair styles / bald hide the GLB hair shell.
     Part nodes that are themselves a SkinnedMesh (bottom_jeans, glasses) must stay hidden when their part is off,
     so this pass never re-enables a mesh whose part node is hidden. */
  for (let i = 0; i < H.meshes.length; i++) {
    const it = H.meshes[i];
    if (!it.part) {
      if (it.fist && it.slot === 'outfit_primary') it.mesh.visible = longSleeve;
      continue;
    }
    const pn = H.parts[it.part];
    if (pn && pn.visible === false) { it.mesh.visible = false; continue; }
    if (it.slot === 'eyes' || it.slot === 'eye_white' || it.slot === 'pupil' || it.slot === 'lips') it.mesh.visible = false;
    else if (it.slot === 'hair') it.mesh.visible = it.part === hairNode && hsRaw !== 'bald';
    else it.mesh.visible = true;
  }
  if (H.hpAnchor) H.hpAnchor.visible = !!L.headphones && hv;
  const ov = H.overlay;
  if (ov && ov.eyes) {
    const setVar = (k, v) => {
      const el = ov[k]; if (!el) return;
      if (el.set) el.set(v);
      if (el.holder) el.holder.visible = hv;
      else if (el instanceof THREE.Group) el.visible = hv && !!v;
    };
    setVar('eyes', L.eyeShape);
    setVar('brows', L.browStyle);
    setVar('mouth', L.expression);
    setVar('beards', L.facialHair);
    setVar('glasses', L.glasses ? L.glassesStyle : '');
    setVar('hats', L.hatStyle);
    setVar('hair', overlayHair ? hsKey : '');
    setVar('earrings', L.earrings ? 1 : '');
    setVar('bandana', L.bandana ? 1 : '');
    setVar('mask', L.mask ? 1 : '');
    if (ov.chain) ov.chain.visible = !!L.chain;
    if (ov.watch) ov.watch.visible = !!L.watch;
    if (ov.backpack) ov.backpack.visible = !!L.backpack;
  }
  /* body type (+ build slider) widens the skinned model in x/z; height stays on the character group scale */
  const bt = BODY_TYPES[L.body] || BODY_TYPES.average;
  const bd = Math.max(0.85, Math.min(1.2, Number(L.build) || 1));
  const bw = bt.w * bd, bdp = bt.d * bd;
  H.model.scale.set(bw, 1, bdp);
  /* face shape subtly reshapes the CC0 head; the head bone also cancels the x/z body widening so the head keeps
     its own proportions instead of stretching with buff/heavy builds */
  if (H.bones.head && H.headBaseScale) {
    const fc = FACE_SHAPE_CFG[L.faceShape] || FACE_SHAPE_CFG.oval;
    H.bones.head.scale.set(H.headBaseScale.x * fc.sx / bw, H.headBaseScale.y * fc.sy, H.headBaseScale.z * fc.sx / bdp);
  }
  H.look = L;
}
function chHeroSetHeadVisible(g, v) {
  const H = g.userData.hero; if (!H) return;
  H.headVisible = !!v;
  if (H.look) chHeroApplyLook(g, H.look);
  else if (H.hpAnchor) H.hpAnchor.visible = false;
}
/* attach a skinned clone to an existing procedural character: procedural meshes become invisible controllers,
   the hero model is added as a child of the same group (origin at feet, faces -Z like the procedural rig) */
function chHeroAttach(g) {
  if (!HERO.ready || !g || g.userData.hero || g.userData.procRig) return false;
  const ud = g.userData, K = ud.lookKit;
  const model = chHeroCloneSkinned(HERO.proto);
  model.name = 'HeroCC0';
  const H = { model, meshes: [], parts: {}, bones: {}, headVisible: ud._headVis !== false, matKey: '', look: ud._look || null, hpAnchor: null, hpModel: null };
  const isPart = {}; for (let i = 0; i < HERO_PART_NAMES.length; i++) isPart[HERO_PART_NAMES[i]] = 1;
  /* procedural meshes -> hidden; keep the procedural headphone kit visible as fallback until the FiiO GLB is on */
  const procMeshes = [];
  g.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    let p = o, hp = false;
    while (p && p !== g) { if (K && p === K.headphones) { hp = true; break; } p = p.parent; }
    if (!hp) procMeshes.push(o);
  });
  model.traverse(o => {
    if (o.isBone) { if (!(o.name in H.bones)) H.bones[o.name] = o; return; }
    if (!o.isSkinnedMesh) return;
    let p = o, pname = '';
    while (p && p !== model) { if (isPart[p.name]) { pname = p.name; break; } p = p.parent; }
    if (pname && !H.parts[pname]) H.parts[pname] = p;
    H.meshes.push({ mesh: o, part: pname, slot: (o.material && o.material.name) || '' });
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
  });
  H.headBaseScale = H.bones.head ? H.bones.head.scale.clone() : null;
  if (H.bones.head) {
    const a = new THREE.Object3D(); a.name = 'HeroHpAnchor';
    a.position.set(HERO_HP.ax, HERO_HP.ay, HERO_HP.az);
    H.bones.head.add(a); H.hpAnchor = a;
  }
  /* closed fists + layered facial/hair/headwear overlay (only for the skinned CC0 body) */
  const MK0 = chHeroMatKit(DEFAULT_SKIN, 0x3b6ea8, 0x23252e, 0x14151a, 0x2a1c14, 0x4a3221, 'solid');
  chHeroFistsAttach(H, MK0);
  H.overlay = chHeroBuildOverlay(H, chGeoKit(), MK0);
  ud.hero = H; ud.skinned = true; ud.procMeshes = procMeshes;
  ud.syncHero = () => chHeroSync(g);
  for (let i = 0; i < procMeshes.length; i++) procMeshes[i].visible = false;
  g.add(model);
  HERO_CHARS.add(g);
  chHeroApplyLook(g, { ...DEFAULT_LOOK, top: 'tee', bottom: 'jeans', shoeStyle: 'sneakers', belt: true });
  if (ud._look) chHeroApplyLook(g, ud._look);
  chHeroSync(g);
  try { chHeadphonesModel(g); } catch (e) { }
  return true;
}
function chHeroDecodeB64(b64) {
  const bin = atob(b64), n = bin.length, u8 = new Uint8Array(n);
  for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
  return u8.buffer;
}
function chHeroLoad() {
  if (HERO.ready) return Promise.resolve(true);
  if (HERO.loading) return HERO.loading;
  HERO.loading = new Promise((resolve) => {
    const b64 = (typeof window !== 'undefined' && window.__HERO_GLB_B64) || '';
    const extUrl = (typeof window !== 'undefined' && window.__GLB_ASSETS && window.__GLB_ASSETS.hero) || '';
    if ((!b64 && !extUrl) || typeof THREE.GLTFLoader !== 'function') { HERO.failed = true; resolve(false); return; }
    let settled = false;
    const done = (ok, err) => {
      if (settled) return; settled = true;
      if (!ok) { HERO.failed = true; console.warn('[hero] ' + (err && err.message ? err.message : 'load failed') + ' — procedural characters stay'); }
      resolve(!!ok);
    };
    const parseBuf = (buf) => { try {
      new THREE.GLTFLoader().parse(buf, '', gltf => {
        try {
          const proto = gltf.scene || (gltf.scenes && gltf.scenes[0]);
          if (!proto) { done(false, new Error('no scene')); return; }
          proto.updateMatrixWorld(true);
          let n = 0;
          proto.traverse(o => { if (o.isSkinnedMesh) { n++; o.castShadow = true; o.receiveShadow = true; if (o.geometry) o.geometry.userData.shared = true; } });
          if (!n) { done(false, new Error('no skinned mesh')); return; }
          HERO.proto = proto; HERO.meshCount = n; HERO.ready = true; HERO.failed = false;
          done(true);
        } catch (e) { done(false, e); }
      }, err => done(false, err || new Error('GLB parse failed')));
    } catch (e) { done(false, e); } };
    if (extUrl && typeof fetch === 'function') {
      fetch(extUrl).then(r => { if (!r.ok) throw new Error('hero GLB fetch ' + r.status); return r.arrayBuffer(); })
        .then(parseBuf)
        .catch(e => { if (b64) { try { parseBuf(chHeroDecodeB64(b64)); } catch (e2) { done(false, e2); } } else done(false, e); });
    } else if (b64) {
      try { parseBuf(chHeroDecodeB64(b64)); } catch (e) { done(false, e); }
    } else done(false, new Error('hero GLB missing'));
  });
  return HERO.loading;
}
function chHeroApplyAll() {
  if (!HERO.ready) return 0;
  let n = 0;
  CH_REG.forEach(g => { try { if (!g.userData.hero && chHeroAttach(g)) n++; } catch (e) { console.warn('[hero] attach failed', e); } });
  return n;
}
const BODY_TYPES = {
  slim:     { w: 0.86, d: 0.88, arm: 0.84, leg: 0.86, sh: 0.95 },
  average:  { w: 1.00, d: 1.00, arm: 1.00, leg: 1.00, sh: 1.00 },
  athletic: { w: 1.10, d: 1.05, arm: 1.16, leg: 1.05, sh: 1.05 },
  heavy:    { w: 1.22, d: 1.22, arm: 1.26, leg: 1.17, sh: 1.02 },
  buff:     { w: 1.14, d: 1.08, arm: 1.34, leg: 1.12, sh: 1.04 }
};
const HAIR_STYLES = ['short', 'buzz', 'long', 'bun', 'mohawk', 'quiff', 'afro', 'ponytail', 'spiky', 'braids', 'bob', 'curly', 'bald'];
const TOP_STYLES = ['tee', 'hoodie', 'jacket'];
const BOTTOM_STYLES = ['jeans', 'shorts'];
const SHOE_STYLES = ['sneakers', 'canvas'];
const BEARD_STYLES = ['none', 'stubble', 'goatee', 'moustache', 'full'];
const EYE_SHAPES = ['round', 'almond', 'narrow', 'wide'];
const FACE_SHAPES = ['oval', 'round', 'square', 'long', 'heart'];
const BROW_STYLES = ['natural', 'thick', 'thin', 'arched', 'angry'];
const EXPRESSIONS = ['neutral', 'smile', 'grin', 'serious'];
const GLASSES_STYLES = ['round', 'square', 'shades', 'aviator', 'visor'];
const HAT_STYLES = ['none', 'cap', 'beanie', 'bucket', 'cowboy', 'beret', 'tophat'];
const PATTERNS = ['solid', 'stripes', 'hoops', 'plaid', 'camo', 'graphic'];

function makeCharacter(opt = {}) {
  const lk0 = sanitizeLook(Object.assign({}, DEFAULT_LOOK, opt));
  const kit = chGeoKit();
  const MK = charMatKit(lk0.skin, lk0.shirt, lk0.pants, lk0.shoes, lk0.hair, lk0.eye, lk0.pattern);
  const lookKit = Object.assign({ _matKey: MK._key }, MK);
  const g = new THREE.Group();
  const HIP = 0.88, TH = 0.43;

  /* pelvis pivot: rotating it swings hips, torso and both legs together (hip drive / body yaw) */
  const pelvis = new THREE.Group(); pelvis.position.set(0, HIP, 0); g.add(pelvis);
  const pelvisBody = new THREE.Group(); pelvis.add(pelvisBody);
  chAdd(pelvisBody, kit.pelvis, lookKit, r => r === 'pants' || r === 'dark');
  const beltG = new THREE.Group(); pelvisBody.add(beltG); chAdd(beltG, kit.belt, lookKit, false);

  const sideVars = (src, styles, side) => { const v = {}; for (const st of styles) v[st] = src[st][side]; return v; };
  const mkLeg = (sx) => {
    const side = sx > 0 ? 'L' : 'R';
    const thigh = new THREE.Group(); thigh.position.set(sx * 0.098, 0, 0); pelvis.add(thigh);
    const thighV = chAddVariant(thigh, sideVars(kit.thighs, BOTTOM_STYLES, side), lookKit, true);
    const knee = new THREE.Group(); knee.position.set(0, -TH, 0); thigh.add(knee);
    const lowerV = chAddVariant(knee, sideVars(kit.legLower, BOTTOM_STYLES, side), lookKit, r => r === 'pants' || r === 'pantsDk' || r === 'skin' || r === 'sock');
    const shoeV = chAddVariant(knee, sideVars(kit.shoes, SHOE_STYLES, side), lookKit, r => r === 'shoes' || r === 'pantsDk');
    return { thigh, knee, thighV, lowerV, shoeV };
  };
  const L = mkLeg(1), R = mkLeg(-1);

  const torso = new THREE.Group(); torso.position.set(0, 0.10, 0); pelvis.add(torso);
  const torsoV = chAddVariant(torso, kit.torsos, lookKit, r => r === 'shirt' || r === 'cuff' || r === 'shirtDk');

  const mkArm = (sx) => {
    const side = sx > 0 ? 'L' : 'R';
    const arm = new THREE.Group(); arm.position.set(sx * 0.214, 0.418, 0); torso.add(arm);
    const armV = chAddVariant(arm, sideVars(kit.arms, TOP_STYLES, side), lookKit, true);
    const elbow = new THREE.Group(); elbow.position.set(0, -0.30, 0); arm.add(elbow);
    const elbowV = chAddVariant(elbow, sideVars(kit.elbows, TOP_STYLES, side), lookKit, r => r === 'shirt' || r === 'shirtDk' || r === 'skin');
    const hand = new THREE.Group(); hand.position.set(0, -0.285, 0); elbow.add(hand);
    chAdd(hand, sx > 0 ? kit.handL : kit.handR, lookKit, true);
    arm.rotation.z = sx * 0.075;
    return { arm, elbow, hand, armV, elbowV };
  };
  const AL = mkArm(1), AR = mkArm(-1);

  const neck = new THREE.Group(); neck.position.set(0, 0.522, 0); torso.add(neck);
  chAdd(neck, kit.neck, lookKit, true);

  const head = new THREE.Group(); head.position.set(0, 0.655, 0); torso.add(head);
  const F = kit.faceProc;
  const faceCtl = {
    base: chAddVariant(head, F.base, lookKit, r => r === 'skin'),
    eyes: chAddVariant(head, F.eyes, lookKit, false),
    brows: chAddVariant(head, F.brows, lookKit, false),
    mouth: chAddVariant(head, F.mouth, lookKit, false),
    beards: chAddVariant(head, F.beards, lookKit, false),
    glasses: chAddVariant(head, F.glasses, lookKit, false),
    hats: chAddVariant(head, F.hats, lookKit, false)
  };
  const hairStyles = {};
  for (const st of HAIR_STYLES) {
    const hg = new THREE.Group(); head.add(hg);
    chAdd(hg, kit.hairs[st] || {}, lookKit, false);
    hairStyles[st] = hg;
  }
  const earringsG = new THREE.Group(); head.add(earringsG); chAdd(earringsG, F.acc.earrings, lookKit, false);
  const bandanaG = new THREE.Group(); head.add(bandanaG); chAdd(bandanaG, F.acc.bandana, lookKit, false);
  const maskG = new THREE.Group(); head.add(maskG); chAdd(maskG, F.acc.mask, lookKit, false);
  const headphoneG = new THREE.Group(); head.add(headphoneG); chAdd(headphoneG, kit.headphones, lookKit, false);
  const chainG = new THREE.Group(); torso.add(chainG); chAdd(chainG, kit.acc.chain, lookKit, false);
  const watchG = new THREE.Group(); AL.elbow.add(watchG); chAdd(watchG, kit.acc.watch, lookKit, false);
  const backpackG = new THREE.Group(); torso.add(backpackG); chAdd(backpackG, kit.acc.backpack, lookKit, true);

  g.rotation.order = 'YXZ';
  g.userData.parts = { legL: L.thigh, legR: R.thigh, kneeL: L.knee, kneeR: R.knee, armL: AL.arm, armR: AR.arm, forearmL: AL.elbow, forearmR: AR.elbow, handL: AL.hand, handR: AR.hand, pelvis, torso, head, neck };
  lookKit.headphones = headphoneG;
  lookKit.hairStyles = hairStyles;
  lookKit.face = faceCtl;
  lookKit.belt = beltG; lookKit.chain = chainG; lookKit.watch = watchG; lookKit.backpack = backpackG;
  lookKit.bandana = bandanaG; lookKit.mask = maskG; lookKit.earrings = earringsG;
  lookKit.tops = { torso: torsoV, armL: AL.armV, armR: AR.armV, elbowL: AL.elbowV, elbowR: AR.elbowV };
  lookKit.bottoms = { thighL: L.thighV, thighR: R.thighV, legLowerL: L.lowerV, legLowerR: R.lowerV, shoeL: L.shoeV, shoeR: R.shoeV };
  lookKit.body = { torso, pelvis: pelvisBody, pelvisG: pelvis, armL: AL.arm, armR: AR.arm, legL: L.thigh, legR: R.thigh, head };
  g.userData.lookKit = lookKit;
  const setHeadVis = (v) => { head.visible = !!v; neck.visible = !!v; g.userData._headVis = !!v; if (g.userData.hero) chHeroSetHeadVisible(g, !!v); };
  g.userData.hideHead = () => setHeadVis(false);
  g.userData.setHeadVisible = setHeadVis;
  g.castShadow = true;
  applyCharacterLook(g, lk0);
  if (opt.procedural) g.userData.procRig = true;
  if (!opt.procedural) CH_REG.add(g); if (CH_REG.size > 24) CH_REG.delete(CH_REG.values().next().value);
  if (HERO.ready && !opt.procedural) { try { chHeroAttach(g); } catch (e) { console.warn('[hero] attach failed', e); } }
  return g;
}

function applyCharacterLook(g, look) {
  const K = g.userData.lookKit; if (!K) return;
  const L = sanitizeLook(look || {});
  if (!g.userData.hero) {
    const NK = charMatKit(L.skin, L.shirt, L.pants, L.shoes, L.hair, L.eye, L.pattern);
    if (K._matKey !== NK._key) {
      const map = new Map();
      for (const k of CH_MKEYS) if (K[k] && NK[k] && K[k] !== NK[k]) map.set(K[k], NK[k]);
      if (map.size) g.traverse(o => { if (o.isMesh && map.has(o.material)) o.material = map.get(o.material); });
      for (const k of CH_MKEYS) K[k] = NK[k];
      K._matKey = NK._key;
    }
    if (K.headphones) K.headphones.visible = !!L.headphones;
    if (K.belt) K.belt.visible = L.belt !== false;
    if (K.chain) K.chain.visible = !!L.chain;
    if (K.watch) K.watch.visible = !!L.watch;
    if (K.backpack) K.backpack.visible = !!L.backpack;
    if (K.bandana) K.bandana.visible = !!L.bandana;
    if (K.mask) K.mask.visible = !!L.mask;
    if (K.earrings) K.earrings.visible = !!L.earrings;
    const hs = K.hairStyles || {};
    for (const k in hs) hs[k].visible = (k === L.hairStyle);
    const FC = K.face;
    if (FC) {
      if (FC.base) FC.base.set(L.faceShape);
      if (FC.eyes) FC.eyes.set(L.eyeShape);
      if (FC.brows) FC.brows.set(L.browStyle);
      if (FC.mouth) FC.mouth.set(L.expression);
      if (FC.beards) FC.beards.set(L.facialHair);
      if (FC.glasses) FC.glasses.set(L.glasses ? L.glassesStyle : '');
      if (FC.hats) FC.hats.set(L.hatStyle);
    }
    const TP = K.tops;
    if (TP) {
      TP.torso.set(L.top); TP.armL.set(L.top); TP.armR.set(L.top); TP.elbowL.set(L.top); TP.elbowR.set(L.top);
    }
    const BT = K.bottoms;
    if (BT) {
      BT.thighL.set(L.bottom); BT.thighR.set(L.bottom); BT.legLowerL.set(L.bottom); BT.legLowerR.set(L.bottom);
      BT.shoeL.set(L.shoeStyle); BT.shoeR.set(L.shoeStyle);
    }
    /* body type + build slider + height: torso/pelvis widen, limbs thicken, head keeps proportions */
    const bt = BODY_TYPES[L.body] || BODY_TYPES.average;
    const bd = Math.max(0.85, Math.min(1.2, Number(L.build) || 1));
    const w = bt.w * bd, d = bt.d * bd, armS = bt.arm * (0.90 + 0.10 * bd), legS = bt.leg * (0.92 + 0.08 * bd);
    const B = K.body;
    if (B) {
      B.torso.scale.set(w, 1, d);
      B.pelvis.scale.set(w, 1, d);
      B.armL.scale.set(armS / w, 1, armS / d); B.armR.scale.set(armS / w, 1, armS / d);
      B.legL.scale.set(legS, 1, legS); B.legR.scale.set(legS, 1, legS);
      B.legL.position.x = 0.098 * w; B.legR.position.x = -0.098 * w;
      B.head.scale.set(bt.sh / bt.w, bt.sh, bt.sh / bt.d);
    }
  }
  g.scale.set(1, L.height, 1);
  g.userData._look = L;
  if (g.userData.hero) chHeroApplyLook(g, L);
  else chHeadphonesModel(g);     // swaps the procedural headphone kit for the FiiO FT1 GLB once loaded (part_22)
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
/* two-hand gun aim: right arm extended, left hand cupping the grip underneath */
const POSE_AIM = poseAdd(POSE_ZERO, {
  torsoX: -0.03, torsoY: -0.12, torsoZ: 0.0, pelvisX: 0.0, pelvisY: -0.05, pelvisZ: 0.0,
  headX: 0.03, headY: 0.10, headZ: 0.03,
  legL: 0.16, legR: -0.12, kneeL: -0.20, kneeR: -0.26, legLz: 0.06, legRz: -0.10,
  armR: 1.30, foreR: 0.08, armRz: -0.20, armRy: -0.16,
  armL: 1.22, foreL: 0.72, armLz: 0.08, armLy: 0.44, handLx: 0.38, handLz: -0.14,
  handRx: 0.35, handRz: 0.0, foreLz: 0.06, foreRz: 0.0, dy: -0.03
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
/* two-handed melee guard/ready hold: weapon presented diagonally across the chest, right hand on the handle
   and left hand reaching across to grip below it. Coupled in poseCharacter so both hands stay together through
   swings, smashes and locomotion sway. Arm/stance overlay. */
const POSE_WGUARD = poseAdd(POSE_GUARD, {
  torsoY: 0.18, pelvisY: 0.11, torsoX: -0.05, headY: -0.10,
  legL: 0.18, legR: -0.12, kneeL: -0.28, kneeR: -0.24,
  armR: 0.58, foreR: 1.16, armRz: -0.18, armRy: -0.16, handRx: 0.18, handRz: -0.06, foreRz: 0.04,
  armL: 0.70, foreL: 1.22, armLz: 0.08, armLy: 0.42, handLx: 0.30, handLz: -0.10, foreLz: 0.06
});
/* one-handed blade hold (knife): right hand low guard, left arm free guard */
const POSE_WGUARD1H = poseAdd(POSE_GUARD, {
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
  holy:     [-3.15, -0.20, 0.16, 0.0, -0.05, -0.02, 0.94],
  sledge:   [-3.18, -0.20, 0.08, 0.0, -0.05, -0.02, 0.90],
  wrench:   [-3.15, -0.20, 0.10, 0.0, -0.05, -0.02, 0.90],
  golf:     [-3.15, -0.20, 0.10, 0.0, -0.05, -0.02, 0.90],
  gun:      [-3.15, 0.00, 0.12, 0.012, -0.086, -0.004, 0.90]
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
/* weapon clips: right arm authored for the flipped grip; left arm stays coupled two-handed on the shaft */
POSE_CLIPS.swingW = poseRetune(POSE_CLIPS.swing, [null,
  { armR: 2.20, foreR: 1.24, armRz: -0.30, armRy: 0.12, handRx: 0.30, armL: 2.18, foreL: 1.28, armLz: 0.06, armLy: 0.40, handLx: 0.30, handLz: -0.10 },
  { armR: 1.34, foreR: 0.24, armRz: 0.02, armRy: 0.06, handRx: 0.10, armL: 1.39, foreL: 0.34, armLz: 0.06, armLy: 0.40, handLx: 0.22, handLz: -0.10 },
  { armR: 1.10, foreR: 0.42, armRz: 0.14, armRy: 0.10, handRx: 0.10, armL: 1.17, foreL: 0.50, armLz: 0.08, armLy: 0.40, handLx: 0.22, handLz: -0.10 },
  { armR: 0.66, foreR: 1.26, armRz: -0.20, armRy: -0.26, handRx: 0.10, armL: 0.76, foreL: 1.30, armLz: 0.08, armLy: 0.42, handLx: 0.26, handLz: -0.10 }, null]);
POSE_CLIPS.heavyW = poseRetune(POSE_CLIPS.heavy, [null,
  { armR: 2.42, foreR: 1.08, armRz: -0.22, armRy: 0.10, handRx: 0.28, armL: 2.38, foreL: 1.14, armLz: 0.06, armLy: 0.40, handLx: 0.30, handLz: -0.10 },
  { armR: 0.86, foreR: 0.20, armRz: 0.05, armRy: 0.10, handRx: 0.10, armL: 0.95, foreL: 0.29, armLz: 0.06, armLy: 0.40, handLx: 0.20, handLz: -0.10 },
  { armR: 0.86, foreR: 0.26, armRz: 0.04, armRy: 0.08, handRx: 0.10, armL: 0.95, foreL: 0.35, armLz: 0.06, armLy: 0.40, handLx: 0.20, handLz: -0.10 },
  { armR: 0.70, foreR: 1.24, armRz: -0.20, armRy: -0.22, handRx: 0.10, armL: 0.80, foreL: 1.29, armLz: 0.08, armLy: 0.42, handLx: 0.26, handLz: -0.10 }, null]);
POSE_CLIPS.kickW = poseRetune(POSE_CLIPS.kick, [null,
  { armR: 0.64, foreR: 1.28, armRz: -0.20, armRy: -0.26, handRx: 0.10, armL: 0.75, foreL: 1.33, armLz: 0.08, armLy: 0.42, handLx: 0.26, handLz: -0.10 },
  { armR: 0.70, foreR: 1.14, armRz: -0.24, armRy: -0.26, handRx: 0.10, armL: 0.80, foreL: 1.19, armLz: 0.08, armLy: 0.42, handLx: 0.26, handLz: -0.10 },
  { armR: 0.68, foreR: 1.20, armRz: -0.22, armRy: -0.24, handRx: 0.10, armL: 0.79, foreL: 1.25, armLz: 0.08, armLy: 0.42, handLx: 0.26, handLz: -0.10 },
  { armR: 0.64, foreR: 1.28, armRz: -0.20, armRy: -0.26, handRx: 0.10, armL: 0.75, foreL: 1.33, armLz: 0.08, armLy: 0.42, handLx: 0.26, handLz: -0.10 }, null]);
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
  /* ground locomotion stays active while crouched or blocking; those layers add their own stance/adjustments below */
  const moving = !air && seatedW < 0.5;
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
  /* crouch (blended) + full crouch-walk cycle: short bent-knee steps, lowered torso, counter-swinging arms.
     The extra cycle scales with amp so it blends smoothly from crouch idle (amp 0) to crouch walking/sprinting. */
  if (crouchW > 0.001) {
    poseMixInto(base, POSE_CROUCH, crouchW);
    const cw = amp * crouchW * (blocking ? 0.25 : 1);
    if (cw > 0.001) {
      base.legL += sp * 0.36 * cw; base.legR -= sp * 0.36 * cw;
      base.kneeL -= Math.max(0, sp) * 0.22 * cw;
      base.kneeR -= Math.max(0, -sp) * 0.22 * cw;
      base.armL -= sp * 0.26 * cw; base.armR += sp * 0.26 * cw;
      base.foreL += Math.max(0, sp) * 0.12 * cw; base.foreR += Math.max(0, -sp) * 0.12 * cw;
      base.torsoX += -0.022 * cw - 0.014 * Math.abs(sp) * cw;
      base.torsoY += sp * 0.075 * cw;
      base.pelvisY += -sp * 0.035 * cw;
      base.pelvisX += -0.010 * cw;
      base.dy += (Math.abs(sp) * 0.016 - 0.008) * cw;
      base.legLz += strafe * 0.10 * cw; base.legRz += strafe * 0.10 * cw;
      base.torsoZ += -strafe * 0.06 * cw;
      base.headY += -sp * 0.03 * cw;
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
  /* blocking: readable high guard. Crouch+block keeps most of the crouch lower body while the arms stay in guard;
     walking/shimmy while blocking keeps a real lower-body stride + weight shift under the guard pose. */
  if (blocking && seatedW < 0.5) {
    if (crouchW > 0.001) {
      poseMixInto(base, POSE_BLOCK, 1 - crouchW * 0.85);
      poseArmMix(base, POSE_BLOCK, 1);
      base.handLx += (POSE_BLOCK.handLx - base.handLx) * 0.8;
      base.handRx += (POSE_BLOCK.handRx - base.handRx) * 0.8;
    } else {
      poseMixInto(base, POSE_BLOCK, 1);
    }
    if (moving && amp > 0.001) {
      const bw = amp * (1 - crouchW * 0.35);
      base.legL += sp * 0.34 * bw; base.legR -= sp * 0.34 * bw;
      base.kneeL -= Math.max(0, sp) * 0.30 * bw;
      base.kneeR -= Math.max(0, -sp) * 0.30 * bw;
      base.pelvisY += -sp * 0.10 * bw;
      base.torsoY += sp * 0.07 * bw;
      base.torsoZ += -strafe * 0.05 * bw;
      base.pelvisZ += -strafe * 0.03 * bw;
      base.legLz += strafe * 0.06 * bw; base.legRz += strafe * 0.06 * bw;
      base.dy += -Math.abs(sp) * 0.012 * bw;
      base.armL += sp * 0.05 * bw; base.armR -= sp * 0.05 * bw;
      base.headY += -sp * 0.03 * bw;
    }
  }
  /* melee weapon held: two-handed guard hold (knife stays one-handed) + natural locomotion sway */
  const holdW = clamp(s.holdW || 0, 0, 1);
  const wpnKey = s.wpn || '';
  const oneHandWpn = wpnKey === 'knife';
  if (holdW > 0.003 && !blocking && seatedW < 0.5) {
    poseArmMix(base, oneHandWpn ? POSE_WGUARD1H : POSE_WGUARD, holdW);
    if (moving && !oneHandWpn) {
      const sway = sp * amp * holdW;
      base.armR += sway * 0.16; base.foreR += Math.max(0, -sp) * 0.16 * amp * holdW;
      base.torsoY += sway * 0.05; base.torsoX += -0.02 * amp * holdW;
      base.pelvisY += -sway * 0.06;
    }
  }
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
  /* ---- weapon support coupling: keep the left hand locked onto the handle/shaft through swings and smashes ---- */
  {
    const actType = act ? String(act.type || '') : '';
    const wKey = (act && act.weapon) || wpnKey;
    const skipCouple = !actType ? false : /^(fin|throw|ready|respawn|reset|roll|knock|down|hit|block|use|carry|sit|lounge|jump|land)/.test(actType);
    const coupleW = (holdW > 0.003 && !blocking && seatedW < 0.5 && !air && wKey !== 'gun' && wKey !== 'knife' && !skipCouple) ? holdW : 0;
    if (coupleW > 0.003) {
      const k = coupleW;
      const tgtArmL = res.armR * 0.92 + 0.16;
      const tgtForeL = res.foreR * 0.96 + 0.10;
      const tgtArmLz = res.armRz * 0.30 + 0.02;
      const tgtForeLz = res.foreRz * 0.75;
      res.armL += (tgtArmL - res.armL) * k;
      res.foreL += (tgtForeL - res.foreL) * k;
      res.armLz += (tgtArmLz - res.armLz) * k;
      res.armLy += (0.42 - res.armLy) * k;
      res.foreLz += (tgtForeLz - res.foreLz) * k;
      res.handLx += ((res.handRx + 0.12) - res.handLx) * k;
      res.handLz += (-0.10 - res.handLz) * k;
    }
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
  /* ---- secondary motion: idle breathing/head drift + arm lag behind the walk cycle ---- */
  try {
    const posed = !!act || !!clip || (s.hit > 0);   // never fight attacks, rolls, hit-reacts, or weapon coupling
    const idleK = posed ? 0 : (1 - amp) * (seatedW < 0.5 ? 1 : 0.4) * (air ? 0 : 1);
    if (idleK > 0.01) {
      const sd = s.seed || 0;
      const br2 = Math.sin(t * 1.9 + sd);
      res.torsoX += br2 * 0.016 * idleK;
      res.headX += -br2 * 0.010 * idleK + Math.sin(t * 0.53 + sd * 1.7) * 0.018 * idleK;
      res.headY += Math.sin(t * 0.37 + sd + 7) * 0.028 * idleK;
      res.armL += br2 * 0.012 * idleK; res.armR += br2 * 0.012 * idleK;
      res.dy += br2 * 0.004 * idleK;
    }
    if (!posed && moving && amp > 0.05) {
      const lag = Math.sin(ph - 0.9);
      res.armL += lag * 0.03 * amp; res.armR -= lag * 0.03 * amp;
      res.foreL += Math.max(0, -lag) * 0.05 * amp; res.foreR += Math.max(0, lag) * 0.05 * amp;
      res.headZ += lag * 0.012 * amp;
    }
  } catch (e) { }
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
  if (g.userData.syncHero) g.userData.syncHero();   // skinned CC0 model: copy the controller rotations onto its bones
  return res.dy;
}
/* debug / verification handle for the pose system */
window.__pose = { poseCharacter, evalPoseClip, POSE_CLIPS, POSE_JOINTS, POSE_EASE, WPN_GRIP, POSE_WGUARD, POSE_WGUARD1H, POSE_AIM };

/* ---------- player look: saved locally and synced with the room ---------- */
const LOOK_COLOR_KEYS = ['skin', 'shirt', 'pants', 'shoes', 'hair', 'eye'];
/* Default skin: natural readable medium tan. Skin hexes are converted sRGB->linear in the hero/material kits, so a
   medium-tan sRGB value (~196,138,97) lands as a warm readable tone under the view-model light rig (the previous
   0x7a4a2d read far too dark after that conversion). Old pale/too-dark defaults auto-migrate to this value. */
const OLD_DEFAULT_SKIN = 0xd7a07e, DEFAULT_SKIN = 0xc48a61;
const OLD_DEFAULT_SKINS = [OLD_DEFAULT_SKIN, 0x7a4a2d, 0xb07a55, 0x8f5e3d, 0x6f4429];
const DEFAULT_LOOK = {
  skin: DEFAULT_SKIN, shirt: 0x3b6ea8, pants: 0x23252e, shoes: 0x14151a, hair: 0x2a1c14, eye: 0x4a3221,
  body: 'average', height: 1.0, build: 1.0,
  hairStyle: 'short', top: 'tee', bottom: 'jeans', shoeStyle: 'sneakers', pattern: 'solid',
  faceShape: 'oval', eyeShape: 'almond', browStyle: 'natural', expression: 'neutral', facialHair: 'none',
  belt: true, headphones: false, glasses: false, glassesStyle: 'round', cap: false, hatStyle: 'none', beard: false,
  chain: false, earrings: false, watch: false, bandana: false, mask: false, backpack: false
};
const lookEnum = (v, list, fb) => (typeof v === 'string' && list.indexOf(v) >= 0) ? v : fb;
function sanitizeLook(l) {
  const out = { ...DEFAULT_LOOK };
  if (!l || typeof l !== 'object') return out;
  for (const k of LOOK_COLOR_KEYS) if (typeof l[k] === 'number' && isFinite(l[k])) out[k] = (l[k] >>> 0) & 0xffffff;
  if (OLD_DEFAULT_SKINS.indexOf(out.skin) >= 0) out.skin = DEFAULT_SKIN;
  for (const k of ['headphones', 'glasses', 'cap', 'beard', 'belt', 'chain', 'earrings', 'watch', 'bandana', 'mask', 'backpack']) {
    if (typeof l[k] === 'boolean') out[k] = l[k];
  }
  if (l.belt !== undefined) out.belt = !!l.belt;
  /* legacy string glasses (or glassesStyle with glasses flag) migrate cleanly */
  if (typeof l.glasses === 'string') {
    const gs = lookEnum(l.glasses, GLASSES_STYLES, l.glasses === 'none' || l.glasses === 'false' ? '' : 'round');
    if (gs) { out.glasses = true; out.glassesStyle = gs; } else out.glasses = false;
  } else if (l.glasses === true) out.glasses = true;
  else if (l.glasses === false) out.glasses = false;
  if (l.glassesStyle !== undefined) { const gs = lookEnum(l.glassesStyle, GLASSES_STYLES, out.glassesStyle); out.glassesStyle = gs; if (typeof l.glasses !== 'boolean' && typeof l.glasses !== 'string' && l.glassesStyle) out.glasses = true; }
  /* headwear: legacy cap flag -> hatStyle; new hatStyle drives cap compatibility flag */
  if (typeof l.hatStyle === 'string') out.hatStyle = lookEnum(l.hatStyle, HAT_STYLES, l.hatStyle === 'none' ? 'none' : 'cap');
  else if (l.cap === true) out.hatStyle = 'cap';
  else if (l.cap === false) out.hatStyle = 'none';
  out.cap = out.hatStyle !== 'none';
  /* facial hair: legacy beard bool -> full beard; facialHair drives beard compatibility flag */
  if (typeof l.facialHair === 'string') out.facialHair = lookEnum(l.facialHair, BEARD_STYLES, l.beard ? 'full' : 'none');
  else if (l.facialHair === true) out.facialHair = 'full';
  else if (l.facialHair === false) out.facialHair = 'none';
  else if (l.beard === true) out.facialHair = 'full';
  else if (l.beard === false) out.facialHair = 'none';
  out.beard = out.facialHair !== 'none';
  if (typeof l.body === 'string' && BODY_TYPES[l.body]) out.body = l.body;
  if (typeof l.hairStyle === 'string') {
    if (HAIR_STYLES.includes(l.hairStyle)) out.hairStyle = l.hairStyle;
    else if (l.hairStyle === 'afro_short' || l.hairStyle === 'afro_medium') out.hairStyle = 'afro';   // legacy values -> new afro style
    else if (HERO_HAIR_NODE[l.hairStyle]) out.hairStyle = l.hairStyle;
  }
  if (typeof l.top === 'string') {
    if (TOP_STYLES.includes(l.top)) out.top = l.top;
    else if (l.top === 'tshirt' || l.top === 't-shirt' || l.top === 'tank' || l.top === 'polo') out.top = 'tee';
    else if (l.top === 'sweatshirt' || l.top === 'hoodie') out.top = 'hoodie';
    else if (l.top === 'flannel' || l.top === 'jacket') out.top = 'jacket';
  }
  if (typeof l.bottom === 'string') {
    if (BOTTOM_STYLES.includes(l.bottom)) out.bottom = l.bottom;
    else if (l.bottom === 'pants' || l.bottom === 'trousers' || l.bottom === 'cargo' || l.bottom === 'cargos' || l.bottom === 'joggers') out.bottom = 'jeans';
  }
  if (typeof l.shoeStyle === 'string') {
    if (SHOE_STYLES.includes(l.shoeStyle)) out.shoeStyle = l.shoeStyle;
    else if (l.shoeStyle === 'trainers' || l.shoeStyle === 'sneakers') out.shoeStyle = 'sneakers';
    else if (l.shoeStyle === 'boots' || l.shoeStyle === 'sandals' || l.shoeStyle === 'canvas') out.shoeStyle = 'canvas';
  }
  out.pattern = lookEnum(l.pattern, PATTERNS, out.pattern);
  out.faceShape = lookEnum(l.faceShape, FACE_SHAPES, out.faceShape);
  out.eyeShape = lookEnum(l.eyeShape, EYE_SHAPES, out.eyeShape);
  out.browStyle = lookEnum(l.browStyle, BROW_STYLES, out.browStyle);
  out.expression = lookEnum(l.expression, EXPRESSIONS, out.expression);
  if (typeof l.height === 'number' && Number.isFinite(l.height)) out.height = Math.max(0.86, Math.min(1.14, l.height));
  if (typeof l.build === 'number' && Number.isFinite(l.build)) out.build = Math.max(0.85, Math.min(1.2, l.build));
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
/* shared default lobby: every online player lands in room "0" (Peer id room3d-0) unless they explicitly host their own lobby or join someone else's code */
const MP_DEFAULT_CODE = '0';
const MP_AUTO_JOIN_TIMEOUT_MS = 1800;        // no answer from room3d-0 within this → assume nobody hosts it and open it ourselves
const MP_AUTO_HOST_TIMEOUT_MS = 8000;        // guard for the "become host of room 0" signaling handshake
const MP_AUTO_RETRY_MIN_MS = 11000, MP_AUTO_RETRY_JITTER_MS = 4000;  // quiet background retry when the broker is unreachable (~11–15 s)
const MP_AUTO_RACE_MIN_MS = 280, MP_AUTO_RACE_JITTER_MS = 620;       // host-race loser / lost-host rejoin delay (jittered so clients don't retry in lockstep)
const MP_AUTO_RACE_MAX = 3;                  // consecutive host-id collisions before backing off to the quiet retry loop
const MP_NO_AUTO = QS.get('solo') === '1' || QS.get('offline') === '1' || QS.get('nopeer') === '1' || QS.get('nolobby') === '1' || QS.get('auto') === '0';
const MP = { peer: null, hostConn: null, conns: new Map(), isHost: false, code: '', myId: '', name: '', color: 0x3b6ea8, status: 'solo · offline', lastSend: 0, remotes: new Map(), autoJoinCode: '', autoJoinTries: 0,
  diverge: '',                               // '' = default shared lobby, 'host' = explicitly hosting own lobby, 'join' = joined someone else's code
  auto: { on: false, code: MP_DEFAULT_CODE, phase: 'off', gen: 0, tries: 0, race: 0, fails: 0, lastErr: '', retryAt: 0, retryTimer: null, joinTimer: null, hostTimer: null, manualOff: false },
  _switching: false, _inLeave: false, unloading: false,
  look: PLAYER_LOOK,
  voice: { enabled: false, stream: null, calls: new Map(), audios: new Map(), talking: false, wantTalk: false } };
const MP_PALETTE = [0x3b6ea8, 0xc0504d, 0x9bbb59, 0x8064a2, 0x4bacc6, 0xf79646, 0x2e8b57, 0xd16a9a];
const mpColor = id => MP_PALETTE[Math.abs([...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % MP_PALETTE.length];
const mpGenCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; };
const mpRole = () => MP.isHost ? 'host' : ((MP.hostConn && MP.hostConn.open) ? 'client' : 'off');
const mpHostStatusLine = () => {
  const n = MP.conns.size + 1;
  if (MP.code === MP_DEFAULT_CODE) return 'HOST · shared lobby ' + MP_DEFAULT_CODE + ' · ' + n + (n === 1 ? ' player' : ' players');
  return 'HOST · room ' + MP.code + ' · ' + n + ' players';
};
function mpAutoAllowed() { return !MP_NO_AUTO && typeof Peer !== 'undefined'; }

/* --- panel UI (lives above the start overlay so it is clickable before/after pointer lock) --- */
const mpEl = document.createElement('div'); mpEl.id = 'mp';
mpEl.innerHTML = `
  <div class="mp-h"><span class="mp-title">ROOM MENU</span><span class="mp-h-r"><button id="mp-social-toggle" title="Show or hide chat and voice">SOCIAL ▾</button><span id="mp-dot" class="off"></span></span></div>
  <div class="mp-sec">
    <div class="mp-label"><b>1</b> PLAY TOGETHER</div>
    <div class="mp-row"><input id="mp-name" maxlength="12" placeholder="your name" title="Your name"><button id="mp-host" title="Open a room other players can join">HOST</button></div>
    <div class="mp-row"><input id="mp-code" maxlength="6" placeholder="ENTER CODE TO JOIN" title="Room code"><button id="mp-join" title="Join a friend's room by code">JOIN</button></div>
    <div id="mp-status">SOLO · OFFLINE</div>
  </div>
  <div class="mp-sec">
    <div class="mp-label"><b>2</b> INVITE A FRIEND</div>
    <div class="mp-row"><input id="mp-link" readonly placeholder="Link appears here when you host"><button id="mp-copy">COPY</button></div>
  </div>
  <div class="mp-sec">
    <div class="mp-label"><b>3</b> LOOK &amp; PLAY</div>
    <div class="mp-row"><button id="mp-customize" class="mp-half">CUSTOMIZE</button><button id="mp-quality" class="mp-half">QUALITY · ${QUALITY.high ? 'HIGH' : 'LOW'}</button></div>
    <button id="mp-landscape" class="mp-wide">FULLSCREEN · LANDSCAPE</button>
  </div>
  <div id="mp-social">
    <div class="mp-row"><button id="mp-voice">Enable voice</button><span id="mp-voice-status">mic off</span></div>
    <div class="mp-row"><input id="mp-chat" maxlength="80" placeholder="Type a message…"><button id="mp-send">SEND</button></div>
    <div id="mp-chatlog" aria-live="polite"></div>
  </div>
  <div class="mp-foot">TAB · OPEN / CLOSE MENU<br>HOLD ALT · FREE CURSOR · ESC · PAUSE</div>`;
ui.appendChild(mpEl);
const mpStatus = (s) => {
  MP.status = s; $('#mp-status').textContent = s;
  const dot = $('#mp-dot'); dot.className = (MP.isHost || MP.hostConn) ? 'on' : 'off';
};
/* username is persistent: the level record is keyed by it, so a random name every load would lose all progress */
(function initPlayerName() {
  const el = $('#mp-name'); if (!el) return;
  let saved = ''; try { saved = (localStorage.getItem('room3d-name') || '').trim().slice(0, 12); } catch (e) { }
  el.value = saved || ('Player' + Math.floor(10 + Math.random() * 89));
  const saveName = () => { try { const v = el.value.trim(); if (v) localStorage.setItem('room3d-name', v.slice(0, 12)); } catch (e) { } };
  saveName();
  el.addEventListener('input', saveName); el.addEventListener('change', saveName);
})();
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
  if (code === MP_DEFAULT_CODE) return base + '?room=' + MP_DEFAULT_CODE;   // shared lobby link (404.html only rewrites 4–6 char path codes)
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
  const okCode = s => s === MP_DEFAULT_CODE || /^[A-Z0-9]{4,6}$/.test(s);
  const q = (QS.get('room') || QS.get('code') || QS.get('r') || '').trim().toUpperCase();
  if (q && okCode(q)) return q;
  const hash = (location.hash || '').replace(/^#\/?/, '').replace(/^room=/i, '').replace(/\/+$/, '').toUpperCase();
  if (okCode(hash)) return hash;
  const parts = location.pathname.split('/').filter(Boolean);
  const last = (parts[parts.length - 1] || '').toUpperCase();
  if (okCode(last) && !/^(dist|room3d|html|index|room)$/i.test(last)) return last;
  return '';
}

function disposeCharResources(char) {
  if (!char || !char.traverse) return;
  char.traverse(o => {
    if (!o.isMesh && !o.isSprite) return;
    if (o.geometry && o.geometry.dispose && !o.userData.keepGeo && !(o.geometry.userData && o.geometry.userData.shared)) { try { o.geometry.dispose(); } catch (e) { } }
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    ms.forEach(m => { if (m && m.dispose && !(m.userData && m.userData.sharedMat)) { try { m.dispose(); } catch (e) { } } });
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
    const drop = () => { const id = c.peer; if (id && MP.conns.get(id) === c) { MP.conns.delete(id); mpRemoveRemote(id); mpStatus(mpHostStatusLine()); } };
    c.on('data', d => mpOnData(d, c));
    c.on('close', drop); c.on('error', drop);
    c.on('open', () => { mpStatus(mpHostStatusLine()); });
  } else {
    c.on('data', d => mpOnData(d, null));
    const drop = () => {
      if (MP.hostConn !== c) return;
      MP.hostConn = null;
      if (MP._inLeave) return;
      if (MP.auto.on && MP.auto.phase === 'client') { mpAutoLostHost(); return; }   // room 0 host vanished → re-run the join-first election so the lobby survives
      if (MP.diverge === 'join' && !MP.autoJoinCode && !MP.unloading && mpAutoAllowed()) { mpStatus('host disconnected — returning to shared lobby'); mpAutoReturnSoon(1200 + Math.random() * 800); return; }
      mpStatus('host disconnected');
    };
    c.on('close', drop); c.on('error', drop);
  }
}
function mpHost() {
  // explicit host → leave the shared default lobby for good (the auto logic must not pull them back)
  MP.diverge = 'host'; MP.auto.on = false; MP.auto.phase = 'off'; mpAutoCancel();
  mpLeaveInternal();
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
  const code = (($('#mp-code') && $('#mp-code').value) || '').trim().toUpperCase();
  if (code === MP_DEFAULT_CODE) { mpJoinDefault(); return; }          // room 0 = shared default lobby (join-first, host fallback)
  if (!/^[A-Z0-9]{4,6}$/.test(code)) { mpStatus('enter a 4–6 character room code'); return; }
  // joining someone else's lobby = explicit divergence from the shared default lobby
  MP.diverge = 'join'; MP.auto.on = false; MP.auto.phase = 'off'; mpAutoCancel();
  if (MP.autoJoinCode && code !== MP.autoJoinCode) { MP.autoJoinCode = ''; MP.autoJoinTries = 0; }
  mpLeaveInternal();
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
  MP._inLeave = true;
  try {
    if (MP.voice && (MP.voice.enabled || MP.voice.stream)) voiceDisable();
    const bye = { t: 'bye', i: MP.myId };
    try { if (MP.hostConn && MP.hostConn.open) MP.hostConn.send(bye); } catch (e) { }
    if (MP.isHost) { MP.conns.forEach(c => { try { if (c.open) c.send(bye); } catch (e) { } try { c.close(); } catch (e) { } }); }
    try { if (MP.peer) MP.peer.destroy(); } catch (e) { }
    MP.conns.forEach((c) => { try { c.close(); } catch (e) { } });
    MP.conns.clear(); MP.peer = null; MP.hostConn = null; MP.isHost = false; MP.code = ''; MP.myId = '';
    const link = $('#mp-link'); if (link) link.value = '';
    mpClearRemotes();
    if (MP.auto.phase !== 'off' && MP.auto.phase !== 'waiting') MP.auto.phase = MP.auto.on ? 'waiting' : 'off';
    if (!silent) mpStatus('solo · offline'); else mpStatus('solo · offline');
  } finally { MP._inLeave = false; }
  if (!MP._switching) mpAutoAfterLeave();   // leave back to solo → return to the shared default lobby shortly (unless they opted to host their own)
}
addEventListener('beforeunload', () => { MP.unloading = true; try { mpLeave(true); } catch (e) { } });

/* ---------- shared default lobby (room code 0) ----------
   Join-first: connect to room3d-0; if nobody answers (peer-unavailable / 1.8 s timeout) try to host room3d-0.
   Host race: the loser gets 'unavailable-id' and retries the join with jitter until it gets in.
   Broker unreachable → fail fast to solo, retry quietly every ~11–15 s (no toasts / console noise).
   Host of room 0 gone → clients re-run the same join-first election (host migration).
   Explicit Host / Join code / ?room=CODE set MP.diverge and switch off this manager; leaving someone else's room or the
   default lobby itself brings them back after a short delay, leaving their own hosted lobby stays solo. */
function mpLeaveInternal() { MP._switching = true; try { mpLeave(true); } finally { MP._switching = false; } }
function mpAutoCancel() {
  const A = MP.auto;
  A.gen++;
  if (A.retryTimer) { clearTimeout(A.retryTimer); A.retryTimer = null; }
  if (A.joinTimer) { clearTimeout(A.joinTimer); A.joinTimer = null; }
  if (A.hostTimer) { clearTimeout(A.hostTimer); A.hostTimer = null; }
  A.retryAt = 0;
}
function mpAutoSchedule(ms) {
  const A = MP.auto;
  if (!MP.auto.on || MP.unloading) return;
  if (A.retryTimer) clearTimeout(A.retryTimer);
  A.retryAt = Date.now() + ms;
  A.retryTimer = setTimeout(() => {
    A.retryTimer = null; A.retryAt = 0;
    if (!MP.auto.on || MP.unloading || MP.diverge) return;
    mpAutoEnter();
  }, ms);
}
function mpAutoDropPeerQuiet(peer) {
  // drop the current peer without touching MP.auto / MP.diverge and without triggering the host-lost path
  const wasInLeave = MP._inLeave; MP._inLeave = true;
  try {
    MP.conns.forEach(c => { try { c.close(); } catch (e) { } });
    MP.conns.clear();
    try { if (peer && peer.destroy) peer.destroy(); } catch (e) { }
    if (MP.peer === peer) MP.peer = null;
    MP.hostConn = null; MP.isHost = false; MP.code = ''; MP.myId = '';
    mpClearRemotes();
  } finally { MP._inLeave = wasInLeave; }
}
function mpAutoOffline(reason) {
  const A = MP.auto;
  if (!MP.auto.on) return;
  mpAutoCancel();
  const gen = A.gen;
  A.lastErr = reason || ''; A.fails++; A.race = 0; A.tries = 0;
  mpAutoDropPeerQuiet(MP.peer);
  if (gen !== A.gen) return;
  A.phase = 'waiting';
  mpStatus('solo · offline · retrying shared lobby');
  mpAutoSchedule(MP_AUTO_RETRY_MIN_MS + Math.random() * MP_AUTO_RETRY_JITTER_MS);
}
function mpAutoEnter() {
  const A = MP.auto;
  if (!MP.auto.on || MP.diverge) return;
  if (A.phase === 'joining' || A.phase === 'hosting' || A.phase === 'host' || A.phase === 'client') return;
  if (!mpAutoAllowed()) { MP.auto.on = false; A.phase = 'off'; return; }
  mpAutoConnect();
}
function mpAutoConnect() {
  const A = MP.auto;
  if (!MP.auto.on || MP.diverge) return;
  mpAutoCancel();
  const gen = A.gen;
  mpLeaveInternal();                      // clean slate (also runs the part_14/16 mpLeave hooks)
  if (gen !== A.gen || !MP.auto.on || MP.diverge) return;
  A.tries++;
  mpAutoTryJoin(gen);
}
function mpAutoTryJoin(gen) {
  const A = MP.auto;
  if (gen !== A.gen || !MP.auto.on || MP.diverge) return;
  if (typeof Peer === 'undefined') { mpAutoOffline('PeerJS unavailable'); return; }
  A.phase = 'joining';
  MP.isHost = false; MP.code = MP_DEFAULT_CODE; MP.hostConn = null;
  mpStatus('joining shared lobby ' + MP_DEFAULT_CODE + '…');
  const target = 'room3d-' + MP_DEFAULT_CODE;
  let peer;
  try { peer = new Peer({ debug: 0 }); } catch (e) { mpAutoOffline('webrtc unavailable'); return; }
  MP.peer = peer;
  let settled = false;
  const clearJoinTimer = () => { if (A.joinTimer) { clearTimeout(A.joinTimer); A.joinTimer = null; } };
  A.joinTimer = setTimeout(() => {
    A.joinTimer = null;
    if (settled || gen !== A.gen || !MP.auto.on || MP.peer !== peer) return;
    settled = true;
    mpAutoTryHost(gen);                   // nobody answered the join → nobody hosts room 0 → open it ourselves
  }, MP_AUTO_JOIN_TIMEOUT_MS);
  peer.on('open', id => {
    if (gen !== A.gen || !MP.auto.on || MP.peer !== peer || settled) return;
    MP.myId = id; MP.color = mpColor(id);
    let c = null;
    try { c = peer.connect(target, { reliable: true }); } catch (e) { c = null; }
    if (!c) { settled = true; clearJoinTimer(); mpAutoTryHost(gen); return; }
    MP.hostConn = c;
    c.on('open', () => {
      if (gen !== A.gen || !MP.auto.on || MP.peer !== peer || settled) return;
      settled = true; clearJoinTimer();
      A.phase = 'client'; A.tries = 0; A.race = 0; A.fails = 0; A.lastErr = '';
      mpAddConn(c);                       // attach data/close handlers now that the channel is live
      mpStatus('connected · shared lobby ' + MP_DEFAULT_CODE);
    });
    c.on('error', () => { });             // peer-unavailable is reported on the peer itself; the join timer covers silence
  });
  peer.on('call', c => { if (typeof pc16RouteIncomingCall === 'function' && pc16RouteIncomingCall(c)) return; mpVoiceIncoming(c); });
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { } });
  peer.on('error', e => {
    if (gen !== A.gen || !MP.auto.on || MP.peer !== peer) return;
    const t = e && e.type;
    if (t === 'peer-unavailable') {
      if (settled) return;
      settled = true; clearJoinTimer();
      mpAutoTryHost(gen);                 // no host in room 0 → become the host so the next player auto-joins us
      return;
    }
    if (settled) return;
    settled = true; clearJoinTimer();
    mpAutoOffline('lobby error: ' + t);
  });
}
function mpAutoTryHost(gen) {
  const A = MP.auto;
  if (gen !== A.gen || !MP.auto.on || MP.diverge) return;
  if (typeof Peer === 'undefined') { mpAutoOffline('PeerJS unavailable'); return; }
  mpLeaveInternal();
  if (gen !== A.gen || !MP.auto.on || MP.diverge) return;
  A.phase = 'hosting';
  MP.isHost = false; MP.code = MP_DEFAULT_CODE; MP.hostConn = null; MP.myId = '';
  mpStatus('opening shared lobby ' + MP_DEFAULT_CODE + '…');
  let peer;
  try { peer = new Peer('room3d-' + MP_DEFAULT_CODE, { debug: 0 }); } catch (e) { mpAutoOffline('webrtc unavailable'); return; }
  MP.peer = peer;
  let settled = false;
  const clearHostTimer = () => { if (A.hostTimer) { clearTimeout(A.hostTimer); A.hostTimer = null; } };
  A.hostTimer = setTimeout(() => {
    A.hostTimer = null;
    if (settled || gen !== A.gen || !MP.auto.on || MP.peer !== peer) return;
    settled = true;
    mpAutoOffline('lobby server timeout');
  }, MP_AUTO_HOST_TIMEOUT_MS);
  peer.on('open', id => {
    if (gen !== A.gen || !MP.auto.on || MP.peer !== peer) return;
    settled = true; clearHostTimer();
    MP.isHost = true; MP.code = MP_DEFAULT_CODE; MP.myId = id; MP.color = mpColor(id);
    const ci = $('#mp-code'); if (ci && (!ci.value || ci.value === MP_DEFAULT_CODE)) ci.value = MP_DEFAULT_CODE;
    const li = $('#mp-link'); if (li) li.value = mpInviteLink(MP_DEFAULT_CODE);
    A.phase = 'host'; A.tries = 0; A.race = 0; A.fails = 0; A.lastErr = '';
    mpStatus(mpHostStatusLine());
  });
  peer.on('connection', c => {
    if (gen !== A.gen || !MP.auto.on || MP.peer !== peer) { try { c.close(); } catch (e) { } return; }
    if (!MP.isHost) { MP.isHost = true; MP.code = MP_DEFAULT_CODE; A.phase = 'host'; settled = true; clearHostTimer(); }
    mpAddConn(c);
  });
  peer.on('call', c => { if (typeof pc16RouteIncomingCall === 'function' && pc16RouteIncomingCall(c)) return; mpVoiceIncoming(c); });
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { } });
  peer.on('error', e => {
    if (gen !== A.gen || !MP.auto.on || MP.peer !== peer) return;
    const t = e && e.type;
    if (t === 'unavailable-id') {
      // another player claimed room3d-0 at the same time → we lost the host race → retry joining shortly (jittered)
      if (settled) return;
      settled = true; clearHostTimer();
      MP.isHost = false;
      if (A.race >= MP_AUTO_RACE_MAX) { mpAutoOffline('shared lobby busy'); return; }
      A.race++;
      mpAutoDropPeerQuiet(peer);
      A.phase = 'waiting';
      mpStatus('joining shared lobby ' + MP_DEFAULT_CODE + '…');
      mpAutoSchedule(MP_AUTO_RACE_MIN_MS + Math.random() * MP_AUTO_RACE_JITTER_MS);
      return;
    }
    if (settled) return;
    settled = true; clearHostTimer();
    mpAutoOffline('lobby error: ' + t);
  });
}
function mpAutoLostHost() {
  // the host of room 0 vanished (closed tab / left): run the join-first election again so the lobby survives
  const A = MP.auto;
  if (!MP.auto.on) return;
  mpAutoCancel();
  A.phase = 'waiting';
  mpStatus('shared lobby lost — rejoining…');
  mpAutoSchedule(MP_AUTO_RACE_MIN_MS + Math.random() * (MP_AUTO_RACE_JITTER_MS + 400));
}
function mpAutoReturnSoon(ms) {
  MP.diverge = ''; MP.auto.on = true; MP.auto.phase = 'waiting'; MP.auto.race = 0;
  mpAutoSchedule(ms);
}
function mpAutoAfterLeave() {
  if (MP.unloading) return;
  const A = MP.auto;
  if (A.manualOff) { MP.auto.on = false; A.phase = 'off'; return; }              // defaultLobby.stop() → stay solo
  if (!mpAutoAllowed()) { MP.auto.on = false; A.phase = 'off'; return; }
  if (MP.diverge === 'host') { MP.auto.on = false; A.phase = 'off'; return; }   // opted to host their own lobby → stay solo
  MP.diverge = '';
  MP.auto.on = true;
  A.phase = 'waiting';
  mpStatus('returning to shared lobby…');
  mpAutoSchedule(1200 + Math.random() * 800);
}
function mpAutoStop() {
  MP.auto.manualOff = true;
  MP.auto.on = false; MP.diverge = '';
  mpAutoCancel();
  MP.auto.phase = 'off';
}
function mpAutoDebug() {
  return { auto: MP.auto.on, code: MP_DEFAULT_CODE, role: mpRole(), state: MP.auto.phase, diverge: MP.diverge, manualOff: MP.auto.manualOff, tries: MP.auto.tries, race: MP.auto.race, fails: MP.auto.fails, lastErr: MP.auto.lastErr, retryAt: MP.auto.retryAt || 0 };
}
function mpAutoStartWhenReady(tries) {
  // wait for the staged boot to finish (all parts loaded, frame loop live) before touching the network
  const b = (typeof window !== 'undefined') ? window.__boot : null;
  if (b && b.started && !b.done && (tries || 0) < 200) { setTimeout(() => mpAutoStartWhenReady((tries || 0) + 1), 200); return; }
  mpAutoEnter();
}
function mpJoinDefault() {
  // explicit "join 0" (typed code / ?room=0 deep link / debug): (re)enter the shared default lobby
  if (typeof Peer === 'undefined') { mpStatus('PeerJS not loaded'); return; }
  MP.autoJoinCode = ''; MP.autoJoinTries = 0;
  MP.diverge = '';
  MP.auto.manualOff = false;
  MP.auto.on = true; MP.auto.phase = 'waiting'; MP.auto.race = 0;
  mpAutoConnect();
}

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
    bl: d.bl ? 1 : 0, rl: d.rl ? 1 : 0, am: d.am || 0, pt: d.pt || 0, lk: d.lk ? sanitizeLook(d.lk) : null, cm: d.cm ? 1 : 0, rdy: d.rdy ? 1 : 0, rd: d.rd || 0, rf: d.rf || 0 };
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
    if (MOVE.rollT > 0) {
      msg.rd = Math.round((MOVE.rollDirX * rx + MOVE.rollDirZ * rz) * 10) / 10 || 0;
      msg.rf = Math.round((MOVE.rollDirX * rz - MOVE.rollDirZ * rx) * 10) / 10 || 0;
    }
  }
  if (MP.isHost) mpRelay(msg, null);
  else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
}

/* preallocated pose state / action scratch for the local body (no per-frame allocations in the pose path) */
const POSE_SELF_STATE = { v: 0, phase: 0, strafe: 0, sprint: 0, block: false, roll: 0, rollDir: 0, hit: 0, crouch: 0, sitK: 0, loungeK: 0, carryK: 0, grounded: true, vy: 0, land: 0, combat: false, ready: false, aimGun: false, holdW: 0, wpn: '', action: null, localAct: null, time: 0, seed: 1 };
const POSE_SELF_ACT = { type: '', weapon: '', k: 0, style: 0, hand: 0, ac: 0 };
/* ---------- roll tumble + downed visual clamping helpers (no per-frame allocations) ---------- */
const _rollE = new THREE.Euler(0, 0, 0, 'YXZ'), _rollQ = new THREE.Quaternion(), _rollV = new THREE.Vector3();
const _rollOut = { x: 0, y: 0, z: 0 };
function chRollPose(x, baseY, z, yaw, rxRoll, rzRoll, pivY) {
  _rollE.set(rxRoll, yaw, rzRoll, 'YXZ'); _rollQ.setFromEuler(_rollE);
  _rollV.set(0, pivY, 0).applyQuaternion(_rollQ);
  _rollOut.x = x - _rollV.x; _rollOut.y = baseY + pivY - _rollV.y; _rollOut.z = z - _rollV.z;
  return _rollOut;
}
function chFreeAt(x, z, feetY, rad) {
  rad = rad || 0.26;
  if (typeof inWorld === 'function' && !inWorld(x, z, rad)) return false;
  if (typeof colliders !== 'undefined' && colliders) {
    const cs = colliders;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i]; if (c.off) continue;
      if (c.top <= (feetY || 0) + 0.08) continue;
      const cx = x < c.x1 ? c.x1 : (x > c.x2 ? c.x2 : x), cz = z < c.z1 ? c.z1 : (z > c.z2 ? c.z2 : z);
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < rad * rad) return false;
    }
  }
  return true;
}
const _lieOut = { x: 0, z: 0 };
/* keep a fallen body (root at feet, body extending along local +z after the fall-over pitch) out of walls/furniture */
function chClampLying(x, z, yaw, feetY, fallK, height) {
  const k = Math.max(0, Math.min(1, fallK || 0)); if (k <= 0.04) return null;
  const h = height || 1;
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  const free = (ox, oz) => {
    if (!chFreeAt(ox, oz, feetY, 0.27)) return false;
    for (let s = 1; s <= 3; s++) {
      const t = 0.40 * s * k * h;
      if (!chFreeAt(ox + dx * t, oz + dz * t, feetY, 0.24)) return false;
    }
    return true;
  };
  if (free(x, z)) return null;
  for (let r = 0.15; r <= 1.8; r += 0.15) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const ox = x + Math.cos(a) * r, oz = z + Math.sin(a) * r;
      if (free(ox, oz)) { _lieOut.x = ox; _lieOut.z = oz; return _lieOut; }
    }
  }
  for (let r = 0.12; r <= 2.4; r += 0.12) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const ox = x + Math.cos(a) * r, oz = z + Math.sin(a) * r;
      if (chFreeAt(ox, oz, feetY, 0.24)) { _lieOut.x = ox; _lieOut.z = oz; return _lieOut; }
    }
  }
  return null;
}
const SELF_ROLL_VIS = { x: 0, z: 0, active: false };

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
    S.time = totalT; S.seed = 1; S.holdW = 0; S.wpn = '';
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
        S.wpn = FIGHT.wpn || '';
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
      SELF_ROLL_VIS.active = false;
      selfBody.position.set(froot.x, froot.y + dy, froot.z);
      selfBody.rotation.x = froot.rx; selfBody.rotation.y = froot.yaw; selfBody.rotation.z = froot.rz;
      selfBody.visible = true; selfShadow.visible = true;
      selfShadow.position.set(froot.x, supportAt(froot.x, froot.z) + 0.014, froot.z);
    } else if (MOVE.rollT > 0) {
      /* proper tuck-and-roll: full 2pi tumble around the body centre synced to MOVE.rollT, axis follows roll direction */
      const kk = Math.max(0, Math.min(1, 1 - MOVE.rollT / 0.42));
      const rdR = MOVE.rollDirX * rx + MOVE.rollDirZ * rz;
      const rdF = MOVE.rollDirX * rz - MOVE.rollDirZ * rx;
      const full = kk * Math.PI * 2;
      const rrx = -full * rdF, rrz = -full * rdR;
      const hgt = selfBody.scale.y || 1, pivY = 0.60 * hgt;
      const rp = chRollPose(bx, yVis, bz, player.yaw, rrx, rrz, pivY);
      SELF_ROLL_VIS.x = rrx; SELF_ROLL_VIS.z = rrz; SELF_ROLL_VIS.active = true;
      selfBody.position.set(rp.x, Math.max(yVis + 0.02, rp.y), rp.z);
      selfBody.rotation.x = rrx; selfBody.rotation.y = player.yaw; selfBody.rotation.z = rrz;
      selfShadow.visible = selfBody.visible;
      const sy = supportAt(rp.x, rp.z);
      selfShadow.position.set(rp.x, sy + 0.014, rp.z);
    } else {
      SELF_ROLL_VIS.active = false;
      let fx = bx, fz = bz, fy = yVis + dy, rotX = 0;
      const downedNow = (typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.downed || FIGHT.dead) && !finSelf);
      if (downedNow) {
        if (FIGHT.dead) {
          const d = FIGHT.deathK * FIGHT.deathK * (3 - 2 * FIGHT.deathK);
          rotX = 1.45 * d;
          fy += 0.10 * d;
        }
        const cl = chClampLying(bx, bz, player.yaw, yVis, FIGHT.dead ? Math.min(1, 0.15 + 0.85 * FIGHT.deathK) : 0.55, selfBody.scale.y || 1);
        if (cl) { fx = cl.x; fz = cl.z; }
      }
      selfBody.position.set(fx, fy, fz);
      selfBody.rotation.x = rotX; selfBody.rotation.y = player.yaw; selfBody.rotation.z = 0;
      selfShadow.visible = selfBody.visible;
      const sy = supportAt(fx, fz);
      selfShadow.position.set(fx, sy + 0.014, fz);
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
      RS.wpn = t.w || '';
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
      // fall over when dead, get back up on the next round
      r.deathK = Math.min(1, Math.max(0, (r.deathK || 0) + ((r.dead || r.down) ? dt * 3.2 : -dt * 6)));
      const dk = r.deathK * r.deathK * (3 - 2 * r.deathK);
      const croot = cutRole ? (typeof finRemoteRoot === 'function' ? finRemoteRoot(id) : null) : null;
      const hgtR = r.char.scale.y || 1;
      if (croot) {
        r.char.position.set(croot.x, croot.y + rdy, croot.z);
        r.char.rotation.x = croot.rx; r.char.rotation.y = croot.yaw; r.char.rotation.z = croot.rz;
        if (r.shadow) r.shadow.position.set(croot.x, supportAt(croot.x, croot.z) + 0.014, croot.z);
      } else if (t.rl && r.rollK > 0 && !r.dead && !r.down) {
        /* full tuck-and-roll tumble synced to the network roll progress (axis from right/forward roll components) */
        const full = Math.min(1, r.rollK) * Math.PI * 2;
        const rrx = -full * (t.rf || 0), rrz = -full * (t.rd || 0);
        const pivY = 0.60 * hgtR;
        const rp = chRollPose(c.x, c.y, c.z, c.yaw, rrx, rrz, pivY);
        r.char.rotation.x = rrx; r.char.rotation.y = c.yaw; r.char.rotation.z = rrz;
        r.char.position.set(rp.x, Math.max(c.y + 0.02, rp.y) + rdy * 0.15, rp.z);
        if (r.shadow) r.shadow.position.set(rp.x, supportAt(rp.x, rp.z) + 0.014, rp.z);
      } else {
        let px = c.x, pz = c.z, py = c.y + rdy * (1 - dk) + 0.10 * dk;
        if ((r.dead || r.down) && dk > 0.02) {
          const cl = chClampLying(c.x, c.z, c.yaw, c.y, r.dead ? Math.min(1, 0.15 + 0.85 * dk) : 0.55 * dk, hgtR);
          if (cl) { px = cl.x; pz = cl.z; }
        }
        r.char.rotation.x = 1.45 * dk;
        r.char.rotation.y = c.yaw;
        r.char.rotation.z = 0;
        r.char.position.set(px, py, pz);
        if (r.shadow) r.shadow.position.set(px, supportAt(px, pz) + 0.014, pz);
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
  const note = $('#overlay .note');
  if (code && code !== MP_DEFAULT_CODE) {
    // explicit deep link to someone else's lobby → diverge from the shared default lobby
    MP.diverge = 'join'; MP.auto.on = false; MP.auto.phase = 'off'; mpAutoCancel();
    MP.autoJoinCode = code; MP.autoJoinTries = 0;
    $('#mp-code').value = code;
    if (note) note.textContent = 'auto-joining room ' + code + (IS_MOBILE ? ' · tap to enter' : '');
    setTimeout(() => { if (!MP.isHost && !mpNetActive() && MP.autoJoinCode === code) mpJoin(); }, 900);
    return;
  }
  if (code === MP_DEFAULT_CODE) {
    // deep link to the shared default lobby (0)
    $('#mp-code').value = MP_DEFAULT_CODE;
    if (note) note.textContent = 'joining the shared lobby' + (IS_MOBILE ? ' · tap to enter' : '');
    MP.diverge = ''; MP.auto.manualOff = false; MP.auto.on = true; MP.auto.phase = 'waiting';
    mpAutoStartWhenReady();
    return;
  }
  // no explicit room: every player online lands in the shared default lobby (code 0), join-first then host
  if (mpAutoAllowed()) {
    MP.diverge = ''; MP.auto.manualOff = false; MP.auto.on = true; MP.auto.phase = 'waiting';
    mpStatus('joining shared lobby ' + MP_DEFAULT_CODE + '…');
    mpAutoStartWhenReady();
  } else { MP.auto.on = false; MP.auto.phase = 'off'; }
}
mpBeginAutoJoin();

window.__mp = {
  host: mpHost, join: mpJoin, leave: mpLeave, autoJoin: mpCodeFromUrl,
  voice: { enable: voiceEnable, disable: voiceDisable, talk: voiceTalk },
  chat: mpSendChat,
  defaultLobby: { join: mpJoinDefault, stop: mpAutoStop, state: mpAutoDebug, start: () => { MP.diverge = ''; MP.auto.manualOff = false; MP.auto.on = true; MP.auto.phase = 'waiting'; MP.auto.race = 0; mpAutoEnter(); } },
  state: () => ({ isHost: MP.isHost, code: MP.code, myId: MP.myId, name: MP.name, conns: MP.conns.size, remotes: [...MP.remotes.keys()], status: MP.status, autoJoin: MP.autoJoinCode, auto: MP.auto.on, role: mpRole(), autoState: MP.auto.phase, lobby: mpAutoDebug(), voice: { enabled: MP.voice.enabled, talking: MP.voice.talking, calls: MP.voice.calls.size, audios: MP.voice.audios.size } }),
  remotes: MP.remotes, MP, sendNow: mpSendState, addTestRemote: mpUpdateRemote
};

/* ---------- CC0 hero prewarm: parse the inlined GLB during the loader, upgrade existing characters, compile materials ----------
   run() awaits the parse + upgrades every character created before the model was ready (selfBody, ...).
   show() stages a throw-away hero character in front of the camera for the warm-up render so its materials are
   compiled during the loader; hide() removes it. The late frame hook re-syncs the CC0 bones AFTER every other
   part's frame hook (part_06/11/15 write extra arm/hand poses onto parts.* after poseCharacter ran). */
(function registerHeroPrewarm() {
  if (typeof window === 'undefined') return;
  const tmp = { g: null, hooked: false };
  const heroSyncAll = () => {
    HERO_CHARS.forEach(g => {
      if (!g.parent) { HERO_CHARS.delete(g); return; }
      if (g.userData.hero && g.userData.syncHero) g.userData.syncHero();
    });
  };
  const lateSelfFix = () => {
    if (typeof selfBody === 'undefined' || !selfBody) return;
    if (SELF_ROLL_VIS.active) { selfBody.rotation.x = SELF_ROLL_VIS.x; selfBody.rotation.z = SELF_ROLL_VIS.z; return; }
    const inCut = !!(typeof FIGHT !== 'undefined' && FIGHT && FIGHT.finisher && FIGHT.finisher.cut && typeof finSelfRole === 'function' && finSelfRole());
    if (inCut) return;
    if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.dead) {
      const dk = FIGHT.deathK || 0; selfBody.rotation.x = 1.45 * dk; selfBody.rotation.z = 0;
    } else if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.downed) {
      selfBody.rotation.x = 0; selfBody.rotation.z = 0;
    }
  };
  const lateHook = () => {
    heroSyncAll();
    try { lateSelfFix(); } catch (e) { }
  };
  (window.__prewarm = window.__prewarm || []).push({
    lazy: true, lazyPrio: 7,
    run: async function () {
      const ok = await chHeroLoad();
      if (ok) chHeroApplyAll();
      if (!tmp.hooked && typeof frameHooks !== 'undefined' && frameHooks.push) { frameHooks.push(lateHook); tmp.hooked = true; }
      if (typeof window.__bootPause === 'function') await window.__bootPause();
    },
    show: function () {
      if (tmp.g || !HERO.ready) return;
      let g = null;
      try {
        g = makeCharacter({ skin: DEFAULT_SKIN, shirt: 0x3b6ea8, pants: 0x23252e, shoes: 0x14151a, hair: 0x2a1c14, eye: 0x4a3221, body: 'average', height: 1.0, hairStyle: 'short', top: 'jacket', bottom: 'jeans', shoeStyle: 'canvas', belt: true, headphones: false, glasses: true, cap: false, beard: false });
      } catch (e) { return; }
      if (!g || !g.userData.hero) return;
      CH_REG.delete(g);
      g.userData.setHeadVisible(true);
      camera.updateMatrixWorld(true);
      const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
      g.position.set(camera.position.x + fwd.x * 1.5, camera.position.y - 1.05, camera.position.z + fwd.z * 1.5);
      g.rotation.y = Math.atan2(fwd.x, fwd.z);
      g.visible = true;
      scene.add(g); tmp.g = g;
    },
    hide: function () {
      if (!tmp.g) return;
      scene.remove(tmp.g); HERO_CHARS.delete(tmp.g); tmp.g = null;
    }
  });
  window.__hero = {
    state: () => ({ ready: HERO.ready, failed: HERO.failed, meshes: HERO.meshCount, chars: HERO_CHARS.size, kits: HERO_MAT_KIT.size }),
    load: chHeroLoad, applyAll: chHeroApplyAll, attach: chHeroAttach, look: chHeroApplyLook,
    syncAll: () => HERO_CHARS.forEach(g => chHeroSync(g)), HERO, CHARS: HERO_CHARS,
    self: () => (typeof selfBody !== 'undefined') ? selfBody : null
  };
})();
