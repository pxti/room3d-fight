/* ================= LIVING ROOM / KITCHEN EXTENSION + OPENABLE DOOR ================= */
// Built in unscaled room units and parented to worldRoot, so it shares the 1.25x arena scale.
// Entered through the cream door under the AC (bedroom south wall, x:-1.165..-0.315).
// Living room: x:-3..3, z:2.0..7.2, ceiling 2.6. Facing +z from the entry:
//   left (+x) = sofa wall / dining table / far-wall window; right (-x) = wardrobe, black armchair, kitchen run.
const LIVING = { x1: -3.0 * WORLD_SCALE, x2: 3.0 * WORLD_SCALE, z1: 2.0 * WORLD_SCALE, z2: 7.2 * WORLD_SCALE, h: 2.6 * WORLD_SCALE, cz: 4.6 * WORLD_SCALE };
const HALL = { x1: 3.0 * WORLD_SCALE, x2: 7.3 * WORLD_SCALE, z1: 2.5 * WORLD_SCALE, z2: 3.7 * WORLD_SCALE, h: 2.4 * WORLD_SCALE };
const DOOR_WAY = { x1: -1.165 * WORLD_SCALE, x2: -0.315 * WORLD_SCALE, z1: 1.8 * WORLD_SCALE, z2: 2.0 * WORLD_SCALE };
function addColS(x1, z1, x2, z2, top) {
  colliders.push({ x1: Math.min(x1, x2) * WORLD_SCALE, x2: Math.max(x1, x2) * WORLD_SCALE, z1: Math.min(z1, z2) * WORLD_SCALE, z2: Math.max(z1, z2) * WORLD_SCALE, top: top * WORLD_SCALE });
}

const livingG = new THREE.Group();
worldRoot.add(livingG);

/* ---------- door state + animated cream door under the AC (swings into the living room) ---------- */
const DOOR = { open: false, k: 0, pivot: null, collider: null, cx: -0.74 * WORLD_SCALE, cz: 1.80 * WORLD_SCALE };
(() => {
  const caseM = mat({ color: 0xd6cdc0, roughness: 0.58 });
  const darkHardware = mat({ color: 0x352a22, roughness: 0.42, metalness: 0.68 });
  const cx = -0.74, w = 0.85, h = 2.04, z = 1.79;
  // bedroom-side casing
  rbox(0.07, h + 0.06, 0.06, 0.008, caseM, cx - w / 2 - 0.035, (h + 0.06) / 2, z, { parent: livingG, cast: false });
  rbox(0.07, h + 0.06, 0.06, 0.008, caseM, cx + w / 2 + 0.035, (h + 0.06) / 2, z, { parent: livingG, cast: false });
  rbox(w + 0.14, 0.07, 0.06, 0.008, caseM, cx, h + 0.035, z, { parent: livingG, cast: false });
  // living-side casing + jambs through the wall thickness
  rbox(0.07, h + 0.06, 0.06, 0.008, caseM, cx - w / 2 - 0.035, (h + 0.06) / 2, 2.01, { parent: livingG, cast: false });
  rbox(0.07, h + 0.06, 0.06, 0.008, caseM, cx + w / 2 + 0.035, (h + 0.06) / 2, 2.01, { parent: livingG, cast: false });
  rbox(w + 0.14, 0.07, 0.06, 0.008, caseM, cx, h + 0.035, 2.01, { parent: livingG, cast: false });
  rbox(0.03, h, 0.2, 0.006, caseM, cx - w / 2 - 0.012, h / 2, 1.9, { parent: livingG, cast: false });
  rbox(0.03, h, 0.2, 0.006, caseM, cx + w / 2 + 0.012, h / 2, 1.9, { parent: livingG, cast: false });
  rbox(w, 0.03, 0.2, 0.006, caseM, cx, h + 0.012, 1.9, { parent: livingG, cast: false });
  // threshold strip
  rbox(w, 0.018, 0.2, 0.004, mat({ color: 0x8a7a66, roughness: 0.5, metalness: 0.25 }), cx, 0.009, 1.9, { parent: livingG, cast: false });
  // hinged door slab (hinge on the west jamb, handle on the east side)
  const pivot = new THREE.Group(); pivot.position.set(cx - w / 2, 0, 1.83); livingG.add(pivot);
  const slabM = mat({ map: creamDoorTex, roughness: 0.60, emissive: 0xffffff, emissiveMap: creamDoorTex, emissiveIntensity: 0.14 });
  box(w - 0.02, h - 0.02, 0.045, slabM, (w - 0.02) / 2 + 0.01, (h - 0.02) / 2, 0, { parent: pivot });
  const hx = (w - 0.075), hz = -0.055;
  for (const yy of [1.03, 0.925]) cyl(0.024, 0.024, 0.018, darkHardware, hx, yy, hz, { rx: Math.PI / 2, parent: pivot });
  rbox(0.115, 0.018, 0.018, 0.006, darkHardware, hx - 0.05, 1.03, hz - 0.020, { parent: pivot });
  box(0.014, 0.014, 0.026, darkHardware, hx, 1.03, hz - 0.008, { parent: pivot });
  for (const yy of [1.03, 0.925]) { // living-side handle
    cyl(0.024, 0.024, 0.018, darkHardware, hx, yy, 0.055, { rx: Math.PI / 2, parent: pivot });
  }
  rbox(0.115, 0.018, 0.018, 0.006, darkHardware, hx - 0.05, 1.03, 0.075, { parent: pivot });
  DOOR.pivot = pivot;
  DOOR.collider = { x1: -1.155 * WORLD_SCALE, x2: -0.325 * WORLD_SCALE, z1: 1.78 * WORLD_SCALE, z2: 2.02 * WORLD_SCALE, top: 3.0, off: false };
  colliders.push(DOOR.collider);
})();
function nearDoor() { return !seated && Math.hypot(player.x - DOOR.cx, player.z - DOOR.cz) < 1.35 && lookingAt(DOOR.cx, 1.15, DOOR.cz, 0.66); }
function doorPrompt() {
  if (!nearDoor()) return '';
  const open = DOOR.open;
  return IS_MOBILE ? (open ? 'TAP USE — CLOSE DOOR' : 'TAP USE — OPEN DOOR') : (open ? 'E — close the door' : 'E — open the living room door');
}
function interactDoor() {
  if (!nearDoor()) return false;
  DOOR.open = !DOOR.open;
  if (typeof sfx === 'function') sfx('door');
  return true;
}
/* door with angular velocity + momentum, soft-stop damping and bump responsiveness */
DOOR.vel = 0; DOOR.bumpCd = -9;
function doorTick(dt) {
  const tgt = DOOR.open ? 1 : 0;
  const stiff = 46, damp = 10;
  // bump: walking briskly into the closed door gives it a springy nudge that settles shut again
  if (!DOOR.open && DOOR.k < 0.02 && playing && !seated && typeof totalT === 'number' && totalT - DOOR.bumpCd > 0.7) {
    const dx = player.x - DOOR.cx, dz = player.z - DOOR.cz;
    if (Math.abs(dx) < 0.50 * WORLD_SCALE && Math.abs(dz) < 0.16 * WORLD_SCALE && Math.hypot(player.vx, player.vz) > 1.45) {
      DOOR.bumpCd = totalT; DOOR.vel = 1.35;
      if (typeof sfx === 'function') sfx('door', 0.4);
    }
  }
  DOOR.vel += ((tgt - DOOR.k) * stiff - DOOR.vel * damp) * dt;
  DOOR.k += DOOR.vel * dt;
  if (DOOR.k < 0) { DOOR.k = 0; DOOR.vel = 0; }
  else if (DOOR.k > 1) { DOOR.k = 1; DOOR.vel = 0; }
  else if (Math.abs(tgt - DOOR.k) < 0.002 && Math.abs(DOOR.vel) < 0.03) { DOOR.k = tgt; DOOR.vel = 0; }
  if (DOOR.pivot) DOOR.pivot.rotation.y = -DOOR.k * 1.45;
  if (DOOR.collider) DOOR.collider.off = DOOR.k > 0.55 || DOOR.open;
}

/* ---------- living room shell ---------- */
(() => {
  const wallM = mat({ color: 0xd7d1c4, roughness: 1, bumpMap: plasterBump, bumpScale: 0.008, roughnessMap: plasterORM, aoMap: plasterORM, aoMapIntensity: 0.35 });
  const ceilM = mat({ color: 0xe9e6df, roughness: 1, roughnessMap: plasterORM });
  // wood-look tile floor
  const livFloorTex = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#8d7a68'; g.fillRect(0, 0, w, h);
    const rows = 8, cols = 4, pw = w / cols, ph = h / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * pw * 0.5;
      for (let c = -1; c < cols; c++) {
        const x = c * pw + off, y = r * ph, tone = rr(-12, 12);
        g.fillStyle = `rgb(${132 + tone},${113 + tone},${96 + tone})`; g.fillRect(x, y, pw, ph);
        for (let k = 0; k < 16; k++) {
          g.strokeStyle = `rgba(${rr(70, 110)},${rr(58, 92)},${rr(46, 76)},${rr(0.06, 0.18)})`; g.lineWidth = rr(0.7, 2.2);
          const yy = y + rr(6, ph - 6); g.beginPath(); g.moveTo(x + 2, yy); g.lineTo(x + pw - 2, yy + rr(-4, 4)); g.stroke();
        }
        g.fillStyle = 'rgba(35,28,22,.55)'; g.fillRect(x - 1, y, 2, ph); g.fillRect(x, y - 1, pw, 2);
        g.fillStyle = 'rgba(255,246,232,.05)'; g.fillRect(x + 2, y + 2, pw - 4, 2);
      }
    }
  }, { repeat: [3.85, 3.36] });
  const livFloorORM = floorORM.clone(); livFloorORM.repeat.set(3.85, 3.36); livFloorORM.needsUpdate = true;
  mesh(new THREE.PlaneGeometry(6.3, 5.5), mat({ map: livFloorTex, roughness: 1.0, metalness: 0.02, roughnessMap: livFloorORM, metalnessMap: livFloorORM, aoMap: livFloorORM, aoMapIntensity: 0.55, bumpMap: fabricBump, bumpScale: 0.004 }), 0, 0.001, 4.6, { rx: -Math.PI / 2, parent: livingG, cast: false });
  mesh(new THREE.PlaneGeometry(6.3, 5.5), ceilM, 0, 2.6, 4.6, { rx: Math.PI / 2, parent: livingG, cast: false });
  // walls: north (shared) with the doorway at x:-1.165..-0.315
  box(1.935, 2.6, 0.1, wallM, -2.1325, 1.3, 1.95, { parent: livingG });     // west of door
  box(3.415, 2.6, 0.1, wallM, 1.3925, 1.3, 1.95, { parent: livingG });      // east of door
  box(0.85, 0.56, 0.1, wallM, -0.74, 2.32, 1.95, { parent: livingG });      // above door
  box(0.1, 2.6, 5.5, wallM, -3.05, 1.3, 4.6, { parent: livingG });          // west
  // east wall: hallway opening (z 2.5..3.7, h 2.3) + glazed window (z 5.6..7.0, y 0.2..2.25)
  box(0.1, 2.6, 0.65, wallM, 3.05, 1.3, 2.175, { parent: livingG });              // north of hallway opening
  box(0.1, 0.3, 1.2, wallM, 3.05, 2.45, 3.1, { parent: livingG, cast: false });  // header over hallway opening
  box(0.1, 2.6, 1.9, wallM, 3.05, 1.3, 4.65, { parent: livingG });               // between hallway and window
  box(0.1, 0.2, 1.4, wallM, 3.05, 0.1, 6.3, { parent: livingG, cast: false });   // below window
  box(0.1, 0.35, 1.4, wallM, 3.05, 2.425, 6.3, { parent: livingG, cast: false }); // above window
  box(0.1, 2.6, 0.45, wallM, 3.05, 1.3, 7.225, { parent: livingG, cast: false }); // south of window
  // south (far) wall: full wall now that the glazed window moved to the east wall
  box(6.2, 2.6, 0.1, wallM, 0, 1.3, 7.25, { parent: livingG });
  // skirting
  const skirtM = mat({ color: 0xe4dfd4, roughness: 0.6 });
  rbox(5.9, 0.09, 0.02, 0.004, skirtM, 0, 0.045, 7.19, { parent: livingG, cast: false });
  rbox(0.02, 0.09, 0.5, 0.004, skirtM, 2.99, 0.045, 2.25, { parent: livingG, cast: false });   // east, north of hallway
  rbox(0.02, 0.09, 3.5, 0.004, skirtM, 2.99, 0.045, 5.45, { parent: livingG, cast: false });   // east, south of hallway
  rbox(0.02, 0.09, 5.2, 0.004, skirtM, -2.99, 0.045, 4.6, { parent: livingG, cast: false });
  // white trim around the hallway opening (both faces) + wooden threshold strip
  const trimM = mat({ color: 0xe4dfd4, roughness: 0.55 });
  for (const tx of [3.0, 3.1]) {
    rbox(0.05, 2.36, 0.07, 0.008, trimM, tx, 1.18, 2.48, { parent: livingG, cast: false });
    rbox(0.05, 2.36, 0.07, 0.008, trimM, tx, 1.18, 3.72, { parent: livingG, cast: false });
    rbox(0.05, 0.07, 1.34, 0.008, trimM, tx, 2.32, 3.1, { parent: livingG, cast: false });
  }
  rbox(0.07, 0.014, 1.2, 0.004, mat({ color: 0x8a7a66, roughness: 0.5, metalness: 0.25 }), 3.05, 0.007, 3.1, { parent: livingG, cast: false });

  /* ---------- hallway beyond the east wall opening (z 2.5..3.7, runs east to x 7.3) ---------- */
  const hwM = mat({ color: 0xd7d1c4, roughness: 1, bumpMap: plasterBump, bumpScale: 0.008, roughnessMap: plasterORM, aoMap: plasterORM, aoMapIntensity: 0.35 });
  // floor + ceiling (same wood tile scale as the living room floor; hallway ceiling is lower at 2.4)
  const hFloorTex = livFloorTex.clone(); hFloorTex.repeat.set(2.57, 0.73); hFloorTex.needsUpdate = true;
  const hFloorORM = livFloorORM.clone(); hFloorORM.repeat.set(2.57, 0.73); hFloorORM.needsUpdate = true;
  mesh(new THREE.PlaneGeometry(4.2, 1.2), mat({ map: hFloorTex, roughness: 1.0, metalness: 0.02, roughnessMap: hFloorORM, metalnessMap: hFloorORM, aoMap: hFloorORM, aoMapIntensity: 0.55, bumpMap: fabricBump, bumpScale: 0.004 }), 5.2, 0.001, 3.1, { rx: -Math.PI / 2, parent: livingG, cast: false });
  mesh(new THREE.PlaneGeometry(4.2, 1.2), mat({ color: 0xe9e6df, roughness: 1, roughnessMap: plasterORM }), 5.2, 2.4, 3.1, { rx: Math.PI / 2, parent: livingG, cast: false });
  // corridor walls + end wall
  box(4.2, 2.4, 0.1, hwM, 5.2, 1.2, 2.45, { parent: livingG });    // north wall (inner face z 2.5)
  box(4.2, 2.4, 0.1, hwM, 5.2, 1.2, 3.75, { parent: livingG });    // south wall (inner face z 3.7)
  box(0.1, 2.4, 1.4, hwM, 7.35, 1.2, 3.1, { parent: livingG });    // end wall (inner face x 7.3)
  // hallway skirting
  rbox(4.15, 0.09, 0.02, 0.004, skirtM, 5.2, 0.045, 2.51, { parent: livingG, cast: false });
  rbox(4.15, 0.09, 0.02, 0.004, skirtM, 5.2, 0.045, 3.69, { parent: livingG, cast: false });
  rbox(0.02, 0.09, 1.16, 0.004, skirtM, 7.29, 0.045, 3.1, { parent: livingG, cast: false });
  // two white interior doors: one on the north wall, one on the south wall
  const doorWhite = mat({ color: 0xeceae4, roughness: 0.55 });
  const doorTrim = mat({ color: 0xf2f0ea, roughness: 0.5 });
  const doorPanel = mat({ color: 0xe2e0da, roughness: 0.55 });
  const brass = mat({ color: 0xb9a57a, roughness: 0.32, metalness: 0.75 });
  const hallDoor = (dx, wz, face) => {
    // face = +1: door on the north wall facing +z; face = -1: door on the south wall facing -z
    rbox(0.95, 0.07, 0.05, 0.008, doorTrim, dx, 2.06, wz, { parent: livingG, cast: false });
    rbox(0.07, 2.06, 0.05, 0.008, doorTrim, dx - 0.47, 1.03, wz, { parent: livingG, cast: false });
    rbox(0.07, 2.06, 0.05, 0.008, doorTrim, dx + 0.47, 1.03, wz, { parent: livingG, cast: false });
    rbox(0.84, 1.99, 0.04, 0.006, doorWhite, dx, 1.0, wz + face * 0.005, { parent: livingG, cast: false });
    rbox(0.62, 0.74, 0.012, 0.006, doorPanel, dx, 1.48, wz + face * 0.022, { parent: livingG, cast: false });
    rbox(0.62, 0.74, 0.012, 0.006, doorPanel, dx, 0.54, wz + face * 0.022, { parent: livingG, cast: false });
    cyl(0.022, 0.022, 0.02, brass, dx + 0.33, 1.0, wz + face * 0.026, { rx: Math.PI / 2, parent: livingG, cast: false });
    rbox(0.11, 0.016, 0.016, 0.004, brass, dx + 0.28, 1.0, wz + face * 0.042, { parent: livingG, cast: false });
  };
  hallDoor(4.55, 2.505, 1); hallDoor(5.75, 3.695, -1);
  // tall oak wardrobe at the end of the hallway (like the reference photo) + bag and box on top
  const oakM = mat({ color: 0x9a6a3f, roughness: 1, map: woodGrainTex, bumpMap: woodBump, bumpScale: 0.006, roughnessMap: woodORM, metalnessMap: woodORM, aoMap: woodORM, aoMapIntensity: 0.45 });
  const oakDoorM = mat({ color: 0xa87848, roughness: 1, map: woodGrainTex, bumpMap: woodBump, bumpScale: 0.006, roughnessMap: woodORM, aoMap: woodORM, aoMapIntensity: 0.45 });
  rbox(0.55, 2.0, 1.05, 0.02, oakM, 7.0, 1.0, 3.1, { parent: livingG });
  for (const sz of [-1, 1]) {
    rbox(0.025, 1.84, 0.47, 0.01, oakDoorM, 6.712, 1.02, 3.1 + sz * 0.255, { parent: livingG, cast: false });
    rbox(0.02, 0.13, 0.02, 0.005, darkSteel, 6.69, 1.05, 3.1 + sz * 0.06, { parent: livingG, cast: false });
  }
  rbox(0.3, 0.22, 0.34, 0.04, mat({ color: 0x1c1d22, roughness: 0.6 }), 6.98, 2.12, 2.88, { parent: livingG, cast: false });
  rbox(0.26, 0.16, 0.3, 0.02, mat({ color: 0xb89a6a, roughness: 1 }), 6.98, 2.08, 3.32, { parent: livingG, cast: false });
  addColS(6.66, 2.55, 7.3, 3.65, 1.0);
  // doormat, corridor light switch, small framed print
  rbox(0.55, 0.015, 0.8, 0.01, mat({ color: 0x4a3628, roughness: 0.95, bumpMap: fabricBump, bumpScale: 0.006 }), 3.55, 0.012, 3.1, { parent: livingG, cast: false });
  const hswM = mat({ color: 0xf0eee8, roughness: 0.42 });
  rbox(0.088, 0.088, 0.014, 0.004, hswM, 3.35, 1.26, 2.508, { parent: livingG, cast: false });
  rbox(0.026, 0.042, 0.012, 0.004, mat({ color: 0xf6f4ee, roughness: 0.46 }), 3.35, 1.26, 2.518, { parent: livingG, cast: false });
  rbox(0.5, 0.4, 0.03, 0.008, mat({ color: 0x1f1c18, roughness: 0.52 }), 6.0, 1.56, 2.512, { parent: livingG, cast: false });
  plane(0.42, 0.32, mat({ color: 0xb8a488, roughness: 0.85 }), 6.0, 1.56, 2.53, { parent: livingG, cast: false });
  // flush ceiling light + warm point light
  cyl(0.11, 0.11, 0.03, mat({ color: 0xf3ecdc, roughness: 0.5, emissive: 0xfff0dc, emissiveIntensity: 0.5 }), 5.2, 2.385, 3.1, { parent: livingG, cast: false });
  const hallL = new THREE.PointLight(0xffe8d2, 0.17, 4.5, 2); hallL.position.set(5.2, 2.2, 3.1); livingG.add(hallL);
})();

/* ---------- glazed window + teal curtains on the east wall + dark glass door on the far wall ---------- */
(() => {
  const frM = mat({ color: 0xf0ede6, roughness: 0.5 });
  const blackM = mat({ color: 0x17181c, roughness: 0.5 });
  const outTex = canvasTex(512, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.55); sky.addColorStop(0, '#cfe3f7'); sky.addColorStop(1, '#f1ecd8');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8fa06a'; g.fillRect(0, h * 0.55, w, h * 0.45);
    g.fillStyle = '#5f7a48'; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(rr(0, w), rr(h * 0.45, h * 0.72), rr(18, 46), 0, 7); g.fill(); }
    g.fillStyle = '#b79c6a'; g.fillRect(w * 0.1, h * 0.62, w * 0.8, h * 0.38);
    g.fillStyle = '#e7e2d4'; for (let i = 0; i < 9; i++) g.fillRect(w * 0.12 + i * w * 0.09, h * 0.7, 4, h * 0.3);
  });
  // daylight backdrop outside the east window (faces -x into the room)
  plane(1.6, 2.2, new THREE.MeshBasicMaterial({ map: outTex, fog: false, toneMapped: false }), 3.22, 1.25, 6.3, { ry: -Math.PI / 2, parent: livingG, cast: false, recv: false });
  // window frame on the east wall: z 5.6..7.0, y 0.2..2.25
  const wx = 3.03;
  rbox(0.1, 2.06, 0.06, 0.008, frM, wx, 1.23, 5.6, { parent: livingG, cast: false });
  rbox(0.1, 2.06, 0.06, 0.008, frM, wx, 1.23, 7.0, { parent: livingG, cast: false });
  rbox(0.1, 0.06, 1.46, 0.008, frM, wx, 2.25, 6.3, { parent: livingG, cast: false });
  rbox(0.1, 0.06, 1.46, 0.008, frM, wx, 0.21, 6.3, { parent: livingG, cast: false });
  rbox(0.08, 2.02, 0.05, 0.006, frM, wx, 1.23, 6.3, { parent: livingG, cast: false });
  rbox(0.08, 0.04, 1.36, 0.006, frM, wx, 1.2, 6.3, { parent: livingG, cast: false });
  rbox(0.16, 0.035, 1.56, 0.01, frM, 2.97, 0.195, 6.3, { parent: livingG, cast: false }); // interior sill
  const sheerM = mat({ color: 0xf4f2ee, roughness: 0.9, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
  // curtain fabric: repeat matched to the 5 tiles/m of the rbox furniture so texel density agrees
  const tealMap = weaveTex.clone(); tealMap.repeat.set(2.2, 11); tealMap.needsUpdate = true;
  const tealBump = weaveBump.clone(); tealBump.repeat.set(2.2, 11); tealBump.needsUpdate = true;
  const tealORM = weaveORM.clone(); tealORM.repeat.set(2.2, 11); tealORM.needsUpdate = true;
  const tealM = mat({ color: 0x245754, roughness: 1, map: tealMap, bumpMap: tealBump, bumpScale: 0.008, roughnessMap: tealORM, aoMap: tealORM, aoMapIntensity: 0.5, side: THREE.DoubleSide });
  const drape = (z, w, matM, x = 2.96, amp = 0.035) => {
    const g = new THREE.PlaneGeometry(w, 2.3, 16, 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i); p.setZ(i, Math.sin(px * 34) * amp + Math.sin(px * 13 + py) * amp * 0.6); }
    g.rotateY(-Math.PI / 2); g.computeVertexNormals();
    mesh(g, matM, x, 1.22, z, { parent: livingG, cast: false });
  };
  // teal side drapes + white sheers hung from a rod along the east wall
  drape(5.83, 0.42, tealM); drape(6.77, 0.36, tealM);
  drape(6.05, 0.5, sheerM, 2.94, 0.02); drape(6.55, 0.46, sheerM, 2.94, 0.02);
  cyl(0.012, 0.012, 1.9, blackM, 2.95, 2.4, 6.3, { rx: Math.PI / 2, parent: livingG, cast: false });
  const wl = new THREE.PointLight(0xfff3df, 0.26, 7.0, 2); wl.position.set(2.35, 1.5, 6.3); livingG.add(wl);
  // shadow-casting daylight shaft from the east window into the room
  const lws = new THREE.SpotLight(0xfff1dc, 1.5, 10.5, 0.92, 0.6, 1.5);
  lws.position.set(2.95, 1.95, 6.3); lws.target.position.set(0.0, 0.1, 4.9); livingG.add(lws); livingG.add(lws.target);
  lws.castShadow = true; lws.shadow.mapSize.set(1024, 1024); lws.shadow.camera.near = 0.3; lws.shadow.camera.far = 12; lws.shadow.bias = -0.0005; lws.shadow.normalBias = 0.03; lws.shadow.radius = 2.5;
  // dark glass balcony door stays on the far wall between the fridge and the corner
  rbox(0.74, 2.12, 0.05, 0.012, mat({ color: 0x6a655e, roughness: 0.6 }), 0.85, 1.08, 7.17, { parent: livingG, cast: false });
  plane(0.64, 2.0, mat({ color: 0x15181c, roughness: 0.1, metalness: 0.5 }), 0.85, 1.07, 7.14, { ry: Math.PI, parent: livingG, cast: false });
  rbox(0.54, 0.04, 0.02, 0.008, mat({ color: 0x5a554e, roughness: 0.5 }), 0.85, 1.02, 7.13, { parent: livingG, cast: false });
  // slim picture rail / frame on the blank far wall where the window used to sit
  rbox(0.62, 0.46, 0.03, 0.008, mat({ color: 0x24211d, roughness: 0.52 }), 2.1, 1.58, 7.195, { parent: livingG, cast: false });
  plane(0.54, 0.38, mat({ color: 0xc7b89c, roughness: 0.88 }), 2.1, 1.58, 7.177, { ry: Math.PI, parent: livingG, cast: false });
})();

/* ---------- living room light shafts (volumetric beams) + floating dust ---------- */
const livingBeams = new THREE.Group(); livingG.add(livingBeams);
(() => {
  const beamTex2 = canvasTex(64, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,244,220,.26)'); gr.addColorStop(0.5, 'rgba(255,240,214,.09)'); gr.addColorStop(1, 'rgba(255,240,214,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const bm = new THREE.MeshBasicMaterial({ map: beamTex2, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  // slanted shafts from the east-wall window down into the room
  for (const [bz, w, len, yaw] of [[5.98, 0.46, 2.5, 0.10], [6.30, 0.60, 2.9, 0.0], [6.62, 0.44, 2.4, -0.10]]) {
    const g = new THREE.PlaneGeometry(w, len); g.rotateX(0.95); g.rotateY(Math.PI / 2 + yaw);
    mesh(g, bm, 2.05, 1.12, bz, { parent: livingBeams, cast: false, recv: false });
  }
  // one from the small sink window on the west wall
  mesh(new THREE.PlaneGeometry(0.5, 1.9), bm, -2.42, 1.2, 6.35, { rx: 0.95, ry: -Math.PI / 2 + 0.12, parent: livingBeams, cast: false, recv: false });
})();
const livingDust = (() => {
  const N = 260, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = rr(-2.8, 2.8); pos[i * 3 + 1] = rr(0.3, 2.4); pos[i * 3 + 2] = rr(2.3, 6.9); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.016, map: dustTex, transparent: true, opacity: 0.30, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfff0d8, sizeAttenuation: true, fog: false }));
  pts.userData.home = new Float32Array(pos); pts.userData.n = N;
  livingG.add(pts); return pts;
})();
function updateLivingDust(t) {
  if (typeof livingDust === 'undefined' || !livingDust) return;
  const home = livingDust.userData.home, N = livingDust.userData.n, arr = livingDust.geometry.attributes.position.array;
  for (let i = 0; i < N; i++) {
    const j = i * 3, sp = 0.14 + (i % 9) * 0.03;
    arr[j] = home[j] + Math.sin(t * sp + i * 1.31) * 0.12 + Math.sin(t * sp * 0.41 + i) * 0.06;
    arr[j + 1] = home[j + 1] + Math.sin(t * sp * 0.77 + i * 2.17) * 0.15;
    arr[j + 2] = home[j + 2] + Math.cos(t * sp * 0.59 + i * 0.83) * 0.11;
  }
  livingDust.geometry.attributes.position.needsUpdate = true;
}

/* ---------- kitchen: far-wall run (west half), sink run on the west wall, fridge, clock, shelf ---------- */
(() => {
  const creamM = mat({ color: 0xe9e2d4, roughness: 0.62 });
  const creamDk = mat({ color: 0xd6cebd, roughness: 0.68 });
  const darkWood = mat({ color: 0x3a2a20, roughness: 0.58 });
  const woodCounter = mat({ color: 0x6a4a34, roughness: 1, metalness: 0.06, map: woodGrainTex, bumpMap: woodBump, bumpScale: 0.006, roughnessMap: woodORM, metalnessMap: woodORM, aoMap: woodORM, aoMapIntensity: 0.45 });
  const blackMetal = mat({ color: 0x1a1b1f, roughness: 0.38, metalness: 0.7 });
  const blackM = mat({ color: 0x17181c, roughness: 0.5 });
  const whiteM = mat({ color: 0xf1eee8, roughness: 0.42 });
  const steelM = mat({ color: 0xc9ccd2, roughness: 0.24, metalness: 0.86 });
  // far-wall run x:-2.9..-0.5
  rbox(2.4, 0.86, 0.6, 0.01, creamDk, -1.7, 0.43, 6.89, { parent: livingG });
  rbox(2.48, 0.05, 0.66, 0.015, woodCounter, -1.7, 0.905, 6.88, { parent: livingG });
  for (let i = 0; i < 4; i++) {
    const cx = -2.6 + i * 0.6;
    rbox(0.52, 0.16, 0.028, 0.01, creamM, cx, 0.80, 6.585, { parent: livingG, cast: false });
    rbox(0.52, 0.62, 0.028, 0.01, creamM, cx, 0.41, 6.585, { parent: livingG, cast: false });
    rbox(0.40, 0.50, 0.014, 0.008, creamDk, cx, 0.41, 6.570, { parent: livingG, cast: false });
    rbox(0.40, 0.075, 0.014, 0.006, creamDk, cx, 0.80, 6.570, { parent: livingG, cast: false });
    rbox(0.15, 0.018, 0.022, 0.006, blackMetal, cx, 0.80, 6.555, { parent: livingG, cast: false });
    rbox(0.15, 0.018, 0.022, 0.006, blackMetal, cx, 0.685, 6.555, { parent: livingG, cast: false });
  }
  // honeycomb backsplash
  const hcTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#55504a'; g.fillRect(0, 0, w, h);
    const R = 22;
    for (let row = -1; row < 8; row++) for (let col = -1; col < 8; col++) {
      const cx = col * R * 1.75 + (row % 2 ? R * 0.875 : 0), cy = row * R * 1.52;
      g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; const px = cx + Math.cos(a) * R * 0.92, py = cy + Math.sin(a) * R * 0.92; if (k) g.lineTo(px, py); else g.moveTo(px, py); }
      g.closePath(); g.fillStyle = ['#5e5750', '#67605a', '#4e4a46', '#6c645c'][(row * 3 + col * 5) & 3]; g.fill(); g.strokeStyle = 'rgba(200,190,175,.55)'; g.lineWidth = 2; g.stroke();
    }
  }, { repeat: [3.0, 1] });
  plane(2.42, 0.58, mat({ map: hcTex, roughness: 0.35 }), -1.7, 1.22, 7.19, { ry: Math.PI, parent: livingG, cast: false });
  // shelf + jars/boxes
  box(2.0, 0.035, 0.24, darkWood, -1.75, 1.52, 7.06, { parent: livingG, cast: false });
  for (const bx of [-2.6, -1.75, -0.9]) box(0.03, 0.14, 0.2, blackMetal, bx, 1.44, 7.1, { parent: livingG, cast: false });
  const jarCols = [0x3b6ea8, 0xc04a3a, 0xd9b64a, 0x4a8a5c, 0x8a5ca8, 0xe0d9cb, 0x2f3a4a, 0xc97a3a, 0x6d8f4a, 0xa03a4a];
  for (let i = 0; i < 12; i++) {
    const jx = -2.65 + i * 0.175, c = jarCols[i % jarCols.length], tall = 0.12 + (i % 3) * 0.05;
    if (i % 2) box(0.11, tall, 0.1, mat({ color: c, roughness: 0.6 }), jx, 1.54 + tall / 2, 7.05, { parent: livingG, cast: false });
    else cyl(0.042, 0.046, tall, mat({ color: c, roughness: 0.45 }), jx, 1.54 + tall / 2, 7.04, { parent: livingG, cast: false });
  }
  // wall clock
  const clockTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#15161a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f0ede6'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.stroke();
    g.fillStyle = '#f0ede6'; g.font = 'bold 13px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI * 2; g.fillText(String(i), 64 + Math.sin(a) * 44, 64 - Math.cos(a) * 44); }
    g.strokeStyle = '#f0ede6'; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + 20, 64 - 16); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 - 8, 64 - 34); g.stroke();
  });
  cyl(0.15, 0.15, 0.035, blackMetal, -1.9, 2.03, 7.15, { rx: Math.PI / 2, parent: livingG, cast: false });
  plane(0.28, 0.28, new THREE.MeshBasicMaterial({ map: clockTex, toneMapped: false }), -1.9, 2.03, 7.128, { ry: Math.PI, parent: livingG, cast: false, recv: false });
  // counter appliances
  rbox(0.26, 0.34, 0.28, 0.03, mat({ color: 0x17181c, roughness: 0.36 }), -2.45, 1.10, 6.92, { parent: livingG });
  rbox(0.24, 0.18, 0.18, 0.04, mat({ color: 0x1c1d22, roughness: 0.42 }), -1.85, 1.02, 6.92, { parent: livingG });
  rbox(0.44, 0.26, 0.34, 0.04, mat({ color: 0x222329, roughness: 0.34, metalness: 0.2 }), -1.2, 1.06, 6.93, { parent: livingG });
  plane(0.3, 0.14, mat({ color: 0x0b0c10, roughness: 0.1, metalness: 0.4 }), -1.2, 1.09, 6.758, { ry: Math.PI, parent: livingG, cast: false });
  cyl(0.085, 0.075, 0.2, steelM, -0.72, 1.03, 6.95, { parent: livingG });
  for (let i = 0; i < 5; i++) cyl(0.036, 0.04, 0.11 + (i % 2) * 0.03, mat({ color: [0xc04a3a, 0x2a2b30, 0xd9b64a, 0x3b6ea8, 0xe0d9cb][i], roughness: 0.45 }), -2.55 + i * 0.11, 0.985, 6.72, { parent: livingG, cast: false });
  addColS(-2.9, 6.5, -0.5, 7.2, 0.93);

  // sink run along the west wall (z 5.5..7.2) with a small window + grey sheer curtain above it
  rbox(0.55, 0.86, 1.7, 0.01, creamDk, -2.725, 0.43, 6.35, { parent: livingG });
  rbox(0.6, 0.05, 1.76, 0.015, woodCounter, -2.70, 0.905, 6.35, { parent: livingG });
  for (const cz of [5.86, 6.52]) {
    rbox(0.028, 0.62, 0.6, 0.01, creamM, -2.44, 0.41, cz, { parent: livingG, cast: false });
    rbox(0.014, 0.50, 0.48, 0.008, creamDk, -2.425, 0.41, cz, { parent: livingG, cast: false });
    rbox(0.022, 0.018, 0.15, 0.006, blackMetal, -2.41, 0.685, cz, { parent: livingG, cast: false });
  }
  rbox(0.028, 0.16, 0.6, 0.01, creamM, -2.44, 0.80, 6.52, { parent: livingG, cast: false });
  rbox(0.022, 0.018, 0.15, 0.006, blackMetal, -2.41, 0.80, 6.52, { parent: livingG, cast: false });
  // sink + faucet + dish rack
  rbox(0.4, 0.02, 0.5, 0.02, steelM, -2.68, 0.932, 6.25, { parent: livingG, cast: false });
  rbox(0.32, 0.015, 0.42, 0.02, mat({ color: 0x30343a, roughness: 0.3, metalness: 0.6 }), -2.68, 0.936, 6.25, { parent: livingG, cast: false });
  tube([[-2.92, 0.94, 6.25], [-2.92, 1.15, 6.25], [-2.84, 1.24, 6.25], [-2.74, 1.18, 6.25], [-2.72, 1.08, 6.25]], 0.018, steelM, { parent: livingG, seg: 20, cast: false });
  cyl(0.03, 0.03, 0.08, steelM, -2.68, 0.98, 6.25, { parent: livingG, cast: false });
  for (let i = 0; i < 4; i++) cyl(0.095, 0.06, 0.012, mat({ color: [0xd94a3a, 0xf0b030, 0xf2efe8, 0xd94a3a][i], roughness: 0.5 }), -2.72, 1.03 + i * 0.022, 6.78 + i * 0.035, { rz: Math.PI / 2 - 0.4, parent: livingG, cast: false });
  // dishwasher tree panel on the west run facing the room
  const treeTex = canvasTex(256, 384, (g, w, h) => {
    g.fillStyle = '#3b3a3a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c8b28a'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(w / 2, h - 24); g.quadraticCurveTo(w / 2 + 14, h * 0.6, w / 2, h * 0.3); g.stroke();
    for (let i = 0; i < 9; i++) {
      const y0 = h * 0.3 + i * 22, len = 30 + i * 7, dir = i % 2 ? 1 : -1;
      g.lineWidth = 4; g.beginPath(); g.moveTo(w / 2, y0 + 30); g.quadraticCurveTo(w / 2 + dir * len * 0.6, y0 + 6, w / 2 + dir * len, y0 - 12); g.stroke();
      g.beginPath(); g.arc(w / 2 + dir * len, y0 - 14, 7, 0, 7); g.stroke();
    }
    g.lineWidth = 4; g.beginPath(); g.ellipse(w / 2, h - 22, 70, 12, 0, 0, 7); g.stroke();
  });
  plane(0.44, 0.58, mat({ map: treeTex, roughness: 0.5, metalness: 0.25 }), -2.422, 0.42, 5.86, { ry: Math.PI / 2, parent: livingG, cast: false });
  addColS(-3.0, 5.5, -2.42, 7.2, 0.93);
  // small sink window on the west wall with grey sheer curtain
  const sinkOut = canvasTex(256, 256, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#d6e6f6'); sky.addColorStop(0.6, '#f3efe2'); sky.addColorStop(1, '#9aa57c');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7d8f5e'; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(rr(0, w), rr(h * 0.55, h * 0.85), rr(16, 40), 0, 7); g.fill(); }
  });
  plane(1.0, 1.15, new THREE.MeshBasicMaterial({ map: sinkOut, fog: false, toneMapped: false }), -2.992, 1.52, 6.35, { ry: Math.PI / 2, parent: livingG, cast: false, recv: false });
  const frM2 = mat({ color: 0xf0ede6, roughness: 0.5 });
  rbox(0.06, 1.22, 0.06, 0.006, frM2, -2.98, 1.52, 5.82, { parent: livingG, cast: false });
  rbox(0.06, 1.22, 0.06, 0.006, frM2, -2.98, 1.52, 6.88, { parent: livingG, cast: false });
  rbox(0.06, 0.06, 1.12, 0.006, frM2, -2.98, 2.12, 6.35, { parent: livingG, cast: false });
  rbox(0.06, 0.06, 1.12, 0.006, frM2, -2.98, 0.93, 6.35, { parent: livingG, cast: false });
  rbox(0.05, 1.14, 0.04, 0.005, frM2, -2.98, 1.52, 6.35, { parent: livingG, cast: false });
  const sheerGrey = mat({ color: 0xd9dde2, roughness: 0.9, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  {
    const g = new THREE.PlaneGeometry(0.95, 1.3, 14, 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i); p.setZ(i, Math.sin(px * 30) * 0.025 + Math.sin(px * 11 + py) * 0.015); }
    g.computeVertexNormals();
    mesh(g, sheerGrey, -2.93, 1.55, 6.35, { ry: Math.PI / 2, parent: livingG, cast: false });
  }
  const skl = new THREE.PointLight(0xeaf2ff, 0.20, 4.0, 2); skl.position.set(-2.55, 1.55, 6.35); livingG.add(skl);

  // vintage white fridge with gold mandala wrap + basket of pumpkins on top (far wall, centre)
  const fridgeTex = canvasTex(512, 1024, (g, w, h) => {
    g.fillStyle = '#e9e5dc'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#33312f'; g.fillRect(0, h * 0.42, w, h * 0.58);
    const mandala = (cx, cy, R, col) => {
      g.strokeStyle = col; g.lineWidth = 4;
      for (let ring = 0; ring < 4; ring++) {
        const r = R * (0.28 + ring * 0.2), petals = 8 + ring * 4;
        g.beginPath();
        for (let i = 0; i <= petals * 2; i++) {
          const a = i / (petals * 2) * Math.PI * 2, rr2 = i % 2 ? r * 0.78 : r;
          const px = cx + Math.cos(a) * rr2, py = cy + Math.sin(a) * rr2;
          if (i) g.lineTo(px, py); else g.moveTo(px, py);
        }
        g.closePath(); g.stroke();
      }
      g.beginPath(); g.arc(cx, cy, R * 0.14, 0, 7); g.stroke();
    };
    mandala(w * 0.5, h * 0.70, w * 0.42, '#c8964a');
    mandala(w * 0.5, h * 0.21, w * 0.30, '#b9b2a6');
    g.fillStyle = '#7a7368'; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(rr(20, w - 20), rr(h * 0.45, h * 0.96), rr(3, 7), 0, 7); g.fill(); }
    g.fillStyle = '#2a2825'; g.fillRect(0, h * 0.415, w, 8);
  });
  rbox(0.74, 1.76, 0.66, 0.03, whiteM, 0.05, 0.88, 6.86, { parent: livingG });
  plane(0.71, 1.73, mat({ map: fridgeTex, roughness: 0.42, metalness: 0.08 }), 0.05, 0.88, 6.525, { ry: Math.PI, parent: livingG, cast: false });
  for (const [hy, hh] of [[1.42, 0.5], [0.72, 0.62]]) rbox(0.04, hh, 0.05, 0.015, whiteM, 0.35, hy, 6.50, { parent: livingG, cast: false });
  cyl(0.20, 0.15, 0.16, mat({ color: 0xe9e2d2, roughness: 0.8, side: THREE.DoubleSide }), 0.0, 1.85, 6.9, { open: true, seg: 18, parent: livingG, cast: false });
  mesh(new THREE.TorusGeometry(0.17, 0.01, 6, 20, Math.PI), whiteM, 0.0, 1.93, 6.9, { parent: livingG, cast: false });
  sph(0.09, mat({ color: 0xe06a2a, roughness: 0.55 }), -0.05, 1.82, 6.88, { parent: livingG, sc: [1, 0.82, 1], cast: false });
  sph(0.065, mat({ color: 0xd9551e, roughness: 0.55 }), 0.12, 1.81, 6.86, { parent: livingG, sc: [1, 0.85, 1], cast: false });
  cyl(0.05, 0.05, 0.14, mat({ color: 0x8a6a4a, roughness: 0.5 }), 0.3, 1.84, 6.92, { parent: livingG, cast: false });
  addColS(-0.32, 6.48, 0.42, 7.2, 1.78);
})();

/* ---------- pendant bar light over the dining table ---------- */
(() => {
  const blackM = mat({ color: 0x17181c, roughness: 0.5 });
  const shadeM = mat({ color: 0xf3efe6, roughness: 0.4, emissive: 0xffe2bc, emissiveIntensity: 0.35 });
  const TX = 0.75, TZ = 4.55;
  box(1.3, 0.045, 0.045, blackM, TX, 2.03, TZ, { parent: livingG, cast: false });
  for (const rx of [TX - 0.3, TX, TX + 0.3]) cyl(0.008, 0.008, 0.58, blackM, rx, 2.32, TZ, { parent: livingG, cast: false });
  for (const sx of [TX - 0.45, TX - 0.15, TX + 0.15, TX + 0.45]) {
    cyl(0.034, 0.085, 0.16, shadeM, sx, 1.94, TZ, { parent: livingG, cast: false, seg: 16 });
    cyl(0.036, 0.036, 0.035, blackM, sx, 2.03, TZ, { parent: livingG, cast: false, seg: 12 });
  }
  const pl = new THREE.PointLight(0xffe6c8, 0.10, 6.5, 2); pl.position.set(TX, 1.82, TZ); livingG.add(pl);
  // pendant as a shadow-casting spot over the dining table
  const psp = new THREE.SpotLight(0xffe2c4, 1.15, 7.5, 0.98, 0.65, 1.6);
  psp.position.set(TX, 2.0, TZ); psp.target.position.set(TX, 0, TZ); livingG.add(psp); livingG.add(psp.target);
  psp.castShadow = true; psp.shadow.mapSize.set(1024, 1024); psp.shadow.camera.near = 0.25; psp.shadow.camera.far = 9; psp.shadow.bias = -0.0005; psp.shadow.normalBias = 0.03; psp.shadow.radius = 2.5;
})();

/* ---------- dining table + 4 leather chairs + clutter (centre-left, east of the entry corridor) ---------- */
(() => {
  const tableM = mat({ color: 0x9a6f48, roughness: 1, map: woodGrainTex, bumpMap: woodBump, bumpScale: 0.008, roughnessMap: woodORM, metalnessMap: woodORM, aoMap: woodORM, aoMapIntensity: 0.45 });
  const legM = mat({ color: 0x1b1c20, roughness: 0.4, metalness: 0.6 });
  const leather = mat({ color: 0x5a3a2a, roughness: 0.62, bumpMap: fabricBump, bumpScale: 0.006 });
  const leatherDk = mat({ color: 0x432a1e, roughness: 0.68 });
  const TX = 0.75, TZ = 4.55, TY = 0.75;
  rbox(1.62, 0.055, 0.92, 0.02, tableM, TX, TY, TZ, { parent: livingG });
  for (const sx of [-1, 1]) {
    const fx = TX + sx * 0.62;
    rbox(0.05, 0.86, 0.075, 0.008, legM, fx, 0.39, TZ, { parent: livingG, rz: 0.80 });
    rbox(0.05, 0.86, 0.075, 0.008, legM, fx, 0.39, TZ, { parent: livingG, rz: -0.80 });
    rbox(0.05, 0.05, 0.78, 0.008, legM, fx, 0.05, TZ, { parent: livingG });
  }
  rbox(1.24, 0.045, 0.05, 0.008, legM, TX, 0.36, TZ, { parent: livingG, cast: false });
  const mkChair = (cx, cz, ry) => {
    const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = ry; livingG.add(g);
    for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) rbox(0.028, 0.46, 0.028, 0.006, legM, lx, 0.23, lz, { parent: g });
    rbox(0.46, 0.09, 0.44, 0.035, leather, 0, 0.49, 0.0, { parent: g });
    const back = new THREE.Group(); back.position.set(0, 0.53, -0.20); back.rotation.x = -0.14; g.add(back);
    rbox(0.44, 0.56, 0.075, 0.035, leather, 0, 0.26, 0, { parent: back });
    for (let i = 0; i < 3; i++) rbox(0.012, 0.46, 0.012, 0.004, leatherDk, -0.11 + i * 0.11, 0.25, 0.038, { parent: back, cast: false });
    rbox(0.46, 0.018, 0.05, 0.008, leatherDk, 0, 0.545, 0, { parent: back, cast: false });
  };
  mkChair(TX - 0.40, TZ + 0.51, Math.PI); mkChair(TX + 0.40, TZ + 0.51, Math.PI);
  const whiteM = mat({ color: 0xf2efe8, roughness: 0.3 });
  const glassM2 = mat({ color: 0x9fd0d8, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.45 });
  for (const [dx, dz, r] of [[-0.42, -0.20, 0.12], [0.10, -0.12, 0.11], [-0.15, 0.16, 0.13], [0.42, 0.14, 0.10]]) cyl(r, r * 0.9, 0.022, whiteM, TX + dx, TY + 0.04, TZ + dz, { parent: livingG, cast: false });
  for (const [dx, dz, s] of [[-0.15, 0.16, 1], [0.09, -0.11, 0.9], [-0.45, -0.18, 0.85]]) {
    cyl(0.085 * s, 0.06 * s, 0.07 * s, mat({ color: 0xd9c48a, roughness: 0.35 }), TX + dx, TY + 0.085, TZ + dz, { parent: livingG, cast: false });
  }
  rbox(0.5, 0.025, 0.3, 0.015, mat({ color: 0x1e2024, roughness: 0.35, metalness: 0.4 }), TX + 0.28, TY + 0.06, TZ - 0.12, { ry: 0.2, parent: livingG, cast: false });
  cyl(0.04, 0.045, 0.24, mat({ color: 0x15161a, roughness: 0.4 }), TX - 0.2, TY + 0.15, TZ + 0.0, { parent: livingG, cast: false });
  cyl(0.032, 0.035, 0.2, mat({ color: 0xe0c040, roughness: 0.25 }), TX + 0.14, TY + 0.13, TZ + 0.18, { parent: livingG, cast: false });
  cyl(0.03, 0.03, 0.09, glassM2, TX - 0.55, TY + 0.08, TZ + 0.18, { parent: livingG, cast: false });
  cyl(0.034, 0.03, 0.1, mat({ color: 0x2a3038, roughness: 0.4 }), TX - 0.02, TY + 0.08, TZ - 0.28, { parent: livingG, cast: false });
  sph(0.04, mat({ color: 0x3a2a1a, roughness: 0.5 }), TX + 0.36, TY + 0.07, TZ + 0.05, { parent: livingG, cast: false });
  addColS(-0.1, 3.82, 1.6, 5.28, 0.78);
})();

/* ---------- black metal playpen (near the kitchen, west-centre) ---------- */
(() => {
  const m = mat({ color: 0x1a1b1f, roughness: 0.4, metalness: 0.65 });
  const panel = (cx, cz, len, ry) => {
    const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = ry; livingG.add(g);
    box(len, 0.03, 0.03, m, 0, 0.82, 0, { parent: g, cast: false });
    box(len, 0.03, 0.03, m, 0, 0.05, 0, { parent: g, cast: false });
    box(0.03, 0.80, 0.03, m, -len / 2, 0.43, 0, { parent: g, cast: false });
    box(0.03, 0.80, 0.03, m, len / 2, 0.43, 0, { parent: g, cast: false });
    const n = Math.floor(len / 0.072);
    for (let i = 1; i < n; i++) box(0.01, 0.76, 0.01, m, -len / 2 + i * (len / n), 0.43, 0, { parent: g, cast: false });
  };
  panel(-1.525, 5.5, 0.95, 0);
  panel(-1.525, 6.3, 0.95, 0);
  panel(-2.0, 5.9, 0.80, Math.PI / 2);
  panel(-1.05, 5.9, 0.80, Math.PI / 2);
  addColS(-2.02, 5.47, -1.03, 6.33, 0.84);
})();

/* ---------- TV wall (shared wall, LEFT of the door when entering): TV, AC, TV cabinet, tan armchairs ---------- */
(() => {
  const darkWood = mat({ color: 0x33261e, roughness: 0.56 });
  const woodMid = mat({ color: 0x7a563c, roughness: 1, map: woodGrainTex, bumpMap: woodBump, bumpScale: 0.006, roughnessMap: woodORM, metalnessMap: woodORM, aoMap: woodORM, aoMapIntensity: 0.45 });
  const tanM = mat({ color: 0xb07e56, roughness: 1, map: weaveTex, bumpMap: weaveBump, bumpScale: 0.008, roughnessMap: weaveORM, aoMap: weaveORM, aoMapIntensity: 0.5 });
  const tanDk = mat({ color: 0x8a5e3c, roughness: 1, map: weaveTex, roughnessMap: weaveORM, aoMap: weaveORM, aoMapIntensity: 0.5 });
  const armWood = mat({ color: 0x8a5a34, roughness: 0.48 });
  const blackM = mat({ color: 0x141518, roughness: 0.42 });
  // TV + AC above it
  box(1.38, 0.80, 0.05, blackM, 0.70, 1.48, 2.06, { parent: livingG });
  plane(1.29, 0.71, mat({ color: 0x06070a, roughness: 0.08, metalness: 0.35 }), 0.70, 1.48, 2.088, { parent: livingG, cast: false });
  box(0.16, 0.025, 0.03, mat({ color: 0x8a8d94, roughness: 0.3, metalness: 0.6 }), 0.70, 1.085, 2.07, { parent: livingG, cast: false });
  const acM = mat({ color: 0xeae8e3, roughness: 0.34, metalness: 0.06 });
  rbox(0.86, 0.26, 0.19, 0.03, acM, 0.70, 2.36, 2.11, { parent: livingG });
  sph(0.007, new THREE.MeshBasicMaterial({ color: 0xff2818, toneMapped: false }), 1.0, 2.4, 2.01, { parent: livingG, cast: false });
  // TV cabinet with drawers + clutter on top
  rbox(1.6, 0.55, 0.48, 0.02, darkWood, 0.75, 0.275, 2.27, { parent: livingG });
  for (const dx of [0.25, 0.75, 1.25]) rbox(0.46, 0.4, 0.025, 0.012, mat({ color: 0x42332a, roughness: 0.6 }), dx, 0.29, 2.03, { parent: livingG, cast: false });
  for (const dx of [0.25, 0.75, 1.25]) rbox(0.05, 0.014, 0.02, 0.004, mat({ color: 0xc8b070, roughness: 0.3, metalness: 0.7 }), dx, 0.36, 2.012, { parent: livingG, cast: false });
  const kbTex = canvasTex(256, 96, (g, w, h) => {
    g.fillStyle = '#131418'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) { g.fillStyle = '#26272e'; g.fillRect(6 + c * 20, 6 + r * 22, 17, 17); }
  });
  box(0.42, 0.035, 0.16, mat({ color: 0x15161a, roughness: 0.5 }), 0.55, 0.585, 2.2, { ry: 0.12, parent: livingG, cast: false });
  box(0.405, 0.025, 0.145, blackM, 0.55, 0.607, 2.2, { ry: 0.12, parent: livingG, cast: false });
  plane(0.39, 0.135, mat({ map: kbTex, roughness: 0.5 }), 0.55, 0.621, 2.2, { rx: -Math.PI / 2, rz: 0.12, parent: livingG, cast: false });
  box(0.42, 0.13, 0.28, mat({ color: 0x1d1e22, roughness: 0.55 }), 1.05, 0.62, 2.28, { ry: -0.1, parent: livingG, cast: false });
  const filaTex = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#1c1d21'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2efe8'; g.font = 'bold 44px Arial'; g.textAlign = 'center'; g.fillText('FILA', w / 2, 62); g.font = 'bold 20px Arial'; g.fillText('11990', w / 2, 100); });
  plane(0.26, 0.13, new THREE.MeshBasicMaterial({ map: filaTex, toneMapped: false }), 1.07, 0.61, 2.136, { ry: -0.1, parent: livingG, cast: false });
  for (let i = 0; i < 3; i++) plane(0.22, 0.16, mat({ color: 0xeeebe2, roughness: 0.9, side: THREE.DoubleSide }), 1.3 + i * 0.05, 0.56 + i * 0.004, 2.2 - i * 0.05, { rx: -Math.PI / 2, rz: i * 0.3, parent: livingG, cast: false });
  sph(0.055, mat({ color: 0xb9a48a, roughness: 0.85 }), 1.33, 0.60, 2.14, { parent: livingG, cast: false });
  addColS(-0.07, 2.03, 1.57, 2.52, 0.55);

  // tan leather lounge armchairs in front of the TV wall
  const mkTan = (cx, cz, ry) => {
    const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = ry; livingG.add(g);
    rbox(0.66, 0.17, 0.62, 0.07, tanM, 0, 0.35, 0.03, { parent: g });
    const back = new THREE.Group(); back.position.set(0, 0.42, -0.26); back.rotation.x = -0.16; g.add(back);
    rbox(0.66, 0.72, 0.16, 0.07, tanM, 0, 0.34, 0, { parent: back });
    for (let i = 0; i < 3; i++) rbox(0.014, 0.62, 0.014, 0.005, tanDk, -0.16 + i * 0.16, 0.33, 0.078, { parent: back, cast: false });
    for (const sx of [-1, 1]) {
      rbox(0.075, 0.06, 0.66, 0.025, armWood, sx * 0.38, 0.595, 0.02, { parent: g });
      rbox(0.07, 0.58, 0.075, 0.022, armWood, sx * 0.38, 0.30, 0.30, { parent: g, rx: 0.12 });
      rbox(0.07, 0.56, 0.075, 0.022, armWood, sx * 0.38, 0.29, -0.28, { parent: g });
      rbox(0.06, 0.055, 0.6, 0.02, armWood, sx * 0.33, 0.16, 0.02, { parent: g, cast: false });
    }
    box(0.6, 0.05, 0.03, armWood, 0, 0.13, 0.31, { parent: g, cast: false });
    box(0.6, 0.05, 0.03, armWood, 0, 0.13, -0.29, { parent: g, cast: false });
  };
  mkTan(0.55, 3.05, Math.PI); mkTan(1.35, 3.05, Math.PI);
  addColS(0.10, 2.69, 0.98, 3.41, 0.86);
  addColS(0.90, 2.69, 1.78, 3.41, 0.86);

  // tall wooden wardrobe with glass-panel doors on the west wall near the entry (right side when entering)
  const wr = mat({ color: 0x6a4632, roughness: 1, map: woodGrainTex, bumpMap: woodBump, bumpScale: 0.006, roughnessMap: woodORM, metalnessMap: woodORM, aoMap: woodORM, aoMapIntensity: 0.45 });
  const wg = new THREE.Group(); wg.position.set(-2.72, 0, 2.72); wg.rotation.y = Math.PI / 2; livingG.add(wg);
  rbox(1.12, 2.16, 0.5, 0.02, wr, 0, 1.08, 0, { parent: wg });
  box(1.2, 0.08, 0.58, mat({ color: 0x3c2519, roughness: 0.58 }), 0, 2.19, 0, { parent: wg });
  for (const sx of [-1, 1]) {
    rbox(0.52, 1.94, 0.035, 0.012, woodMid, sx * 0.275, 1.1, 0.255, { parent: wg, cast: false });
    plane(0.36, 1.42, mat({ color: 0x1c1a18, roughness: 0.08, metalness: 0.65 }), sx * 0.275, 1.28, 0.276, { parent: wg, cast: false });
    rbox(0.03, 0.14, 0.03, 0.01, mat({ color: 0xc8a25a, roughness: 0.3, metalness: 0.7 }), sx * 0.055, 1.12, 0.29, { parent: wg, cast: false });
  }
  box(0.4, 0.16, 0.3, blackM, -0.2, 2.31, 0.02, { parent: wg, cast: false });
  box(0.34, 0.12, 0.26, mat({ color: 0xd9c9a8, roughness: 0.7 }), 0.24, 2.29, 0.04, { parent: wg, cast: false });
  addColS(-3.0, 2.14, -2.42, 3.3, 2.2);

  // black leather armchair near the wardrobe (west side)
  const bl = mat({ color: 0x1b1b1f, roughness: 0.55, bumpMap: fabricBump, bumpScale: 0.006 });
  const bg = new THREE.Group(); bg.position.set(-2.05, 0, 3.75); bg.rotation.y = 1.35; livingG.add(bg);
  rbox(0.58, 0.17, 0.56, 0.07, bl, 0, 0.44, 0.02, { parent: bg });
  const bb = new THREE.Group(); bb.position.set(0, 0.5, -0.25); bb.rotation.x = -0.17; bg.add(bb);
  rbox(0.58, 0.78, 0.16, 0.07, bl, 0, 0.36, 0, { parent: bb });
  for (let i = 0; i < 2; i++) rbox(0.014, 0.66, 0.014, 0.005, mat({ color: 0x111114, roughness: 0.5 }), -0.1 + i * 0.2, 0.35, 0.078, { parent: bb, cast: false });
  for (const sx of [-1, 1]) {
    rbox(0.15, 0.42, 0.6, 0.06, bl, sx * 0.36, 0.57, 0.0, { parent: bg });
    rbox(0.13, 0.3, 0.56, 0.04, mat({ color: 0x2a2a2f, roughness: 0.5 }), sx * 0.36, 0.72, 0.0, { parent: bg, cast: false });
  }
  rbox(0.5, 0.16, 0.5, 0.03, blackM, 0, 0.24, 0.02, { parent: bg, cast: false });
  addColS(-2.45, 3.35, -1.65, 4.15, 0.95);

  // grey sofa along the east wall (left side when entering) + cream rug
  const sofaM = mat({ color: 0x7e828c, roughness: 1, map: weaveTex, bumpMap: weaveBump, bumpScale: 0.008, roughnessMap: weaveORM, aoMap: weaveORM, aoMapIntensity: 0.5 });
  const sofaDk = mat({ color: 0x696d77, roughness: 1, map: weaveTex, bumpMap: weaveBump, bumpScale: 0.008, roughnessMap: weaveORM, aoMap: weaveORM, aoMapIntensity: 0.5 });
  const sg = new THREE.Group(); sg.position.set(2.62, 0, 4.75); sg.rotation.y = -Math.PI / 2; livingG.add(sg);
  rbox(1.6, 0.36, 0.78, 0.05, sofaDk, 0, 0.22, 0, { parent: sg });
  rbox(1.6, 0.66, 0.2, 0.06, sofaM, 0, 0.66, -0.32, { parent: sg });
  for (const sx of [-1, 1]) {
    rbox(0.72, 0.17, 0.6, 0.06, sofaM, sx * 0.39, 0.46, 0.03, { parent: sg });
    rbox(0.7, 0.46, 0.16, 0.06, sofaM, sx * 0.39, 0.72, -0.16, { parent: sg, rx: -0.14 });
    rbox(0.17, 0.5, 0.74, 0.05, sofaM, sx * 0.8, 0.44, 0, { parent: sg });
    for (const lz of [-0.28, 0.28]) box(0.06, 0.08, 0.06, blackM, sx * 0.7, 0.04, lz, { parent: sg, cast: false });
  }
  addColS(2.26, 3.92, 3.0, 5.58, 0.82);
  rbox(1.55, 0.035, 1.05, 0.02, mat({ color: 0xd8c8a8, roughness: 1, map: weaveTex, bumpMap: weaveBump, bumpScale: 0.008, roughnessMap: weaveORM, aoMap: weaveORM, aoMapIntensity: 0.5 }), 1.72, 0.02, 4.72, { parent: livingG, cast: false });

  // black geometric wire chandelier near the entry
  const wireM = new THREE.LineBasicMaterial({ color: 0x16161b });
  const chand = new THREE.Group(); chand.position.set(1.75, 2.30, 3.05); livingG.add(chand);
  const cubeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.17, 0.17, 0.17));
  [[0, 0, 0, 0.4, 0.2], [0.12, -0.05, 0.06, 0.9, 0.7], [-0.10, 0.06, -0.07, 0.2, 1.1], [0.01, 0.13, -0.03, 0.6, 0.3]].forEach(([x, y, z, rx, ry]) => {
    const ln = new THREE.LineSegments(cubeGeo, wireM); ln.position.set(x, y, z); ln.rotation.set(rx, ry, 0.3); chand.add(ln);
  });
  const rodG = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.17, 0), new THREE.Vector3(0, 0.30, 0)]);
  chand.add(new THREE.LineSegments(rodG, wireM));
  const entryL = new THREE.PointLight(0xffe9d2, 0.16, 6.0, 2); entryL.position.set(1.2, 2.3, 3.3); livingG.add(entryL);
})();

/* ---------- living room storytelling: floor scuffs, cables, switch, shoes, magazine, tea towel ---------- */
(() => {
  const scuffTex = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let k = 0; k < 26; k++) {
      const x = rr(30, w - 30), y = rr(30, h - 30), r = rr(8, 34);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(28,22,18,${rr(0.10, 0.30)})`); gr.addColorStop(1, 'rgba(28,22,18,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r * rr(0.8, 1.8), r * rr(0.4, 0.9), rr(0, 3), 0, 7); g.fill();
    }
    for (let k = 0; k < 7; k++) { g.strokeStyle = `rgba(20,16,12,${rr(0.08, 0.20)})`; g.lineWidth = rr(1, 3); g.beginPath(); const x = rr(20, w - 60), y = rr(20, h - 20); g.moveTo(x, y); g.quadraticCurveTo(x + rr(20, 50), y + rr(-10, 10), x + rr(50, 90), y + rr(-8, 8)); g.stroke(); }
  });
  const scuffM = new THREE.MeshBasicMaterial({ map: scuffTex, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (const [x, z, s, r] of [[0.15, 2.95, 1.1, 0.3], [0.75, 4.05, 1.25, 1.1], [2.05, 4.55, 1.0, 0.5], [-0.35, 6.05, 1.15, 2.0], [-1.9, 3.35, 0.9, 0.9], [1.35, 3.55, 0.85, 1.6]]) {
    const p = mesh(new THREE.PlaneGeometry(0.9 * s, 0.9 * s), scuffM, x, 0.004, z, { rx: -Math.PI / 2, rz: r, parent: livingG, cast: false, recv: false });
    p.renderOrder = 1;
  }
  // TV power cable down behind the cabinet and along the skirting to the wall
  const cableM = mat({ color: 0x121216, roughness: 0.62 });
  tube([[0.70, 1.09, 2.07], [0.72, 0.92, 2.03], [0.74, 0.58, 2.02], [0.98, 0.52, 2.02], [1.08, 0.30, 2.02], [1.08, 0.07, 2.02], [1.42, 0.03, 2.02], [1.62, 0.03, 2.06]], 0.008, cableM, { parent: livingG, cast: false });
  // light switch on the living side of the shared wall, beside the door
  const swM = mat({ color: 0xf0eee8, roughness: 0.42 });
  rbox(0.088, 0.088, 0.014, 0.004, swM, 0.06, 1.26, 2.012, { parent: livingG, cast: false });
  rbox(0.026, 0.042, 0.012, 0.004, mat({ color: 0xf6f4ee, roughness: 0.46 }), 0.06, 1.26, 2.002, { parent: livingG, cast: false });
  // pair of shoes kicked off by the wardrobe
  const shoeM = mat({ color: 0x2a2c33, roughness: 0.62 });
  for (const [sx, sz, ry] of [[-2.28, 3.42, 0.35], [-2.16, 3.50, 0.18]]) {
    const s = new THREE.Group(); s.position.set(sx, 0, sz); s.rotation.y = ry; livingG.add(s);
    rbox(0.10, 0.075, 0.26, 0.03, shoeM, 0, 0.04, 0, { parent: s });
    rbox(0.095, 0.09, 0.12, 0.03, shoeM, 0, 0.085, -0.07, { parent: s });
  }
  // magazine left on the sofa seat
  const magTex = canvasTex(128, 160, (g, w, h) => {
    g.fillStyle = '#e8e2d4'; g.fillRect(0, 0, w, h); g.fillStyle = '#b23a2a'; g.fillRect(0, 0, w, 34);
    g.fillStyle = '#f4efe2'; g.font = 'bold 22px Arial'; g.fillText('HOME', 10, 25);
    g.fillStyle = '#3a4a5a'; g.fillRect(12, 46, w - 24, 62); g.fillStyle = '#8a7a66'; g.fillRect(12, 116, w - 24, 6); g.fillRect(12, 128, w - 40, 6);
  });
  rbox(0.22, 0.012, 0.29, 0.004, mat({ color: 0xe8e2d4, roughness: 0.7 }), 2.52, 0.565, 4.42, { ry: 0.35, parent: livingG, cast: false });
  plane(0.21, 0.28, mat({ map: magTex, roughness: 0.55 }), 2.52, 0.572, 4.42, { rx: -Math.PI / 2, rz: 0.35, parent: livingG, cast: false });
  // tea towel hanging over the counter edge by the sink
  rbox(0.014, 0.26, 0.18, 0.006, mat({ color: 0xc9d2cf, roughness: 0.95, bumpMap: fabricBump, bumpScale: 0.006 }), -2.392, 0.775, 5.98, { parent: livingG, cast: false });
  rbox(0.03, 0.02, 0.19, 0.008, mat({ color: 0xb8c2bf, roughness: 0.95 }), -2.392, 0.905, 5.98, { parent: livingG, cast: false });
})();

/* ================= PORTAL BATHROOM =================
   A tiled bathroom (inspired by the reference photos) sits in its own clear area east of the hallway
   (local x 8.2..10.6, z -1.3..1.3, h 2.4), so it never overlaps the bedroom, living room or TV wall.
   The light-oak door on the bedroom south wall (x 1.26) is the portal IN; the matching door inside the
   bathroom is the portal OUT. Both rooms live in worldRoot, so multiplayer sync, chat bubbles and combat
   work the same in both. */
const BATH = { x1: 8.2 * WORLD_SCALE, x2: 10.6 * WORLD_SCALE, z1: -1.3 * WORLD_SCALE, z2: 1.3 * WORLD_SCALE, h: 2.4 * WORLD_SCALE, cx: 9.4 * WORLD_SCALE, cz: 0 };
const BATH_DOOR = { bed: { cx: 1.26 * WORLD_SCALE, cz: 1.80 * WORLD_SCALE }, bath: { cx: 9.05 * WORLD_SCALE, cz: 1.30 * WORLD_SCALE } };
const BATH_SPAWN = { bathIn: { x: 9.35 * WORLD_SCALE, z: 0.50 * WORLD_SCALE, yaw: 0 }, bedOut: { x: 1.26 * WORLD_SCALE, z: 1.14 * WORLD_SCALE, yaw: 0 } };
const bathG = new THREE.Group();
worldRoot.add(bathG);
(() => {
  const X1 = 8.2, X2 = 10.6, Z1 = -1.3, Z2 = 1.3, H = 2.4, CX = 9.4;
  const tileClone = (t, rx, ry) => { const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(rx, ry); return c; };
  /* ---------- textures: grey stone wall tiles, dark floor tiles, bump + ORM ---------- */
  const bathTileTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#67686a'; g.fillRect(0, 0, w, h); // grout
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const tx = i * 256 + 3, ty = j * 256 + 3, tw = 250, th = 250;
      const base = 148 + Math.round(rr(-8, 8));
      g.fillStyle = `rgb(${base},${base + 1},${base - 2})`; g.fillRect(tx, ty, tw, th);
      for (let k = 0; k < 44; k++) {
        const d = rr(-15, 12);
        g.fillStyle = `rgba(${base + d},${base + d},${base + d - 2},0.15)`;
        g.beginPath(); g.arc(tx + rr(8, tw - 8), ty + rr(8, th - 8), rr(6, 36), 0, 7); g.fill();
      }
      for (let k = 0; k < 240; k++) { const d = rr(-28, 22); g.fillStyle = `rgba(${base + d},${base + d},${base + d},0.17)`; g.fillRect(tx + rr(0, tw), ty + rr(0, th), rr(1, 2.6), rr(1, 2.6)); }
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(tx, ty, tw, 2);
      g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(tx, ty + th - 2, tw, 2);
    }
  });
  const bathTileBump = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#b6b6b6'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 160; k++) { const v = Math.floor(rr(160, 200)); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rr(14, 42)); gr.addColorStop(0, `rgba(${v},${v},${v},.5)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); g.save(); g.translate(rr(0, w), rr(0, h)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 44, 0, 7); g.fill(); g.restore(); }
    g.fillStyle = '#3a3a3a'; for (const p of [0, 256]) { g.fillRect(p, 0, 5, h); g.fillRect(0, p, w, 5); g.fillRect(p + 251, 0, 5, h); g.fillRect(0, p + 251, w, 5); }
  });
  const bathORM = makeORM(512, (g, w, h) => {
    g.fillStyle = 'rgb(240,190,0)'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 800; k++) { g.fillStyle = `rgb(${Math.floor(rr(200, 250))},${Math.floor(rr(150, 225))},0)`; g.fillRect(rr(0, w), rr(0, h), rr(4, 14), rr(4, 14)); }
    g.fillStyle = 'rgb(90,235,0)'; for (const p of [0, 256]) { g.fillRect(p, 0, 5, h); g.fillRect(0, p, w, 5); }
  });
  const bathFloorTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#191b1d'; g.fillRect(0, 0, w, h); // grout
    const ts = 512 / 3;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const tx = i * ts + 2, ty = j * ts + 2, tw = ts - 4, th = ts - 4;
      const base = 54 + Math.round(rr(-6, 7));
      g.fillStyle = `rgb(${base},${base + 2},${base + 5})`; g.fillRect(tx, ty, tw, th);
      for (let k = 0; k < 22; k++) { const d = rr(-8, 9); g.fillStyle = `rgba(${base + d},${base + d + 2},${base + d + 4},0.35)`; g.beginPath(); g.arc(tx + rr(6, tw - 6), ty + rr(6, th - 6), rr(6, 26), 0, 7); g.fill(); }
      for (let k = 0; k < 110; k++) { const d = rr(-10, 22); g.fillStyle = `rgba(${base + d},${base + d + 2},${base + d + 3},0.3)`; g.fillRect(tx + rr(0, tw), ty + rr(0, th), rr(1, 2), rr(1, 2)); }
    }
  });
  const bathOutTex = canvasTex(256, 256, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#c3d6e6'); sky.addColorStop(1, '#aec4d4');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#33291f'; g.lineCap = 'round';
    const branch = (x, y, len, ang, wd, depth) => {
      if (depth <= 0 || len < 6) return;
      const nx = x + Math.cos(ang) * len, ny = y + Math.sin(ang) * len;
      g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      branch(nx, ny, len * rr(0.58, 0.74), ang + rr(-0.55, 0.55), wd * 0.66, depth - 1);
      branch(nx, ny, len * rr(0.48, 0.68), ang + rr(-0.6, 0.6), wd * 0.62, depth - 1);
    };
    branch(w * 0.10, h * 0.98, 78, -1.22, 7, 5);
    branch(w * 0.50, h * 1.0, 70, -1.45, 6, 5);
    branch(w * 0.88, h * 0.94, 58, -1.85, 5.5, 4);
    branch(w * 0.32, h * 0.86, 46, -0.85, 4, 4);
  });
  const curtainTex = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#e8eef2'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) { const gr = g.createLinearGradient(x, 0, x + 32, 0); gr.addColorStop(0, 'rgba(116,134,148,.18)'); gr.addColorStop(.45, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(116,134,148,.18)'); g.fillStyle = gr; g.fillRect(x, 0, 32, h); }
    const blob = (cx, cy, rx, ry, n) => {
      g.strokeStyle = 'rgba(22,24,28,.86)'; g.lineCap = 'round';
      for (let k = 0; k < n; k++) {
        const a = rr(0, 6.3), r = Math.sqrt(rr(0, 1)), px = cx + Math.cos(a) * rx * r, py = cy + Math.sin(a) * ry * r;
        g.lineWidth = rr(1.2, 2.6); g.beginPath(); g.moveTo(px, py); g.lineTo(px + rr(6, 30), py + rr(6, 26)); g.stroke();
      }
    };
    blob(w * 0.38, h * 0.26, 84, 90, 140);
    blob(w * 0.46, h * 0.80, 92, 84, 160);
    g.fillStyle = '#c8412e'; g.beginPath(); g.arc(w * 0.30, h * 0.265, 7, 0, 7); g.fill();
    g.beginPath(); g.moveTo(w * 0.30, h * 0.29); g.lineTo(w * 0.25, h * 0.33); g.lineTo(w * 0.34, h * 0.32); g.closePath(); g.fill();
  });
  const mirrorTex = canvasTex(256, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#434a54'); gr.addColorStop(.5, '#5d656f'); gr.addColorStop(1, '#383e46');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // soft out-of-focus reflection: dark room edge + maroon wall glow
    for (let k = 0; k < 16; k++) { g.fillStyle = `rgba(112,44,50,${0.035 + k * 0.006})`; g.beginPath(); g.ellipse(w * 0.64, h * 0.50 + rr(-10, 10), w * (0.26 - k * 0.012), h * (0.34 - k * 0.014), 0, 0, 7); g.fill(); }
    for (let k = 0; k < 10; k++) { g.fillStyle = `rgba(22,22,28,${0.06})`; g.beginPath(); g.ellipse(w * 0.28, h * 0.62, w * (0.22 - k * 0.014), h * (0.3 - k * 0.018), 0, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(232,236,240,.42)'; g.beginPath(); g.ellipse(w * 0.60, h * 0.30, w * 0.05, h * 0.024, 0.5, 0, 7); g.fill();
    const hl = g.createLinearGradient(0, 0, w, h); hl.addColorStop(0, 'rgba(255,255,255,.22)'); hl.addColorStop(.35, 'rgba(255,255,255,0)'); hl.addColorStop(.75, 'rgba(255,255,255,.07)');
    g.fillStyle = hl; g.fillRect(0, 0, w, h);
  });
  /* ---------- materials ---------- */
  // world-aligned tiling: every wall piece offsets its UVs by its position so the grout grid runs
  // seamlessly across wall seams (no mismatched half-tiles at corners or around the window opening)
  const wallMat = (uPx, vPy, wid, hei) => {
    const rw = Math.max(0.05, wid / 1.2), rh = Math.max(0.05, hei / 1.2);
    const uo = uPx / 1.2, vo = vPy / 1.2;
    const cl = (t) => { const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(rw, rh); c.offset.set(uo, vo); return c; };
    return mat({ map: cl(bathTileTex), roughness: 0.56, metalness: 0.03, bumpMap: cl(bathTileBump), bumpScale: 0.0025, roughnessMap: cl(bathORM), aoMap: cl(bathORM), aoMapIntensity: 0.35 });
  };
  const floorM = mat({ map: tileClone(bathFloorTex, 1.6, 1.73), roughness: 0.42, metalness: 0.04, bumpMap: tileClone(bathTileBump, 1.6, 1.73), bumpScale: 0.003, roughnessMap: tileClone(bathORM, 1.6, 1.73), aoMap: tileClone(bathORM, 1.6, 1.73), aoMapIntensity: 0.45 });
  const ceilM = mat({ color: 0x282a2f, roughness: 0.96, metalness: 0 });
  const ceramic = mat({ color: 0xf1f0ec, roughness: 0.18, metalness: 0.02 });
  const cabM = mat({ color: 0xe9e8e4, roughness: 0.34, metalness: 0.02 });
  const chrome = mat({ color: 0xb8bcc2, roughness: 0.16, metalness: 0.92 });
  const blackM = mat({ color: 0x161719, roughness: 0.55 });
  const frameM = mat({ color: 0xf0ede6, roughness: 0.5 });
  const trimM = mat({ color: 0xb79a74, roughness: 0.6 });
  const plasticW = mat({ color: 0xeeece6, roughness: 0.42 });
  const towelW = mat({ color: 0xdedcd6, roughness: 0.95, bumpMap: fabricBump, bumpScale: 0.003 });
  const towelD = mat({ color: 0x33363c, roughness: 0.95, bumpMap: fabricBump, bumpScale: 0.003 });
  const darkHardware = mat({ color: 0x352a22, roughness: 0.42, metalness: 0.68 });
  const doorSlabM = mat({ map: oakDoorTex, roughness: 0.58, emissive: 0xffffff, emissiveMap: oakDoorTex, emissiveIntensity: 0.10 });
  const mirrorM = mat({ map: mirrorTex, roughness: 0.08, metalness: 0.35, emissive: 0x1c2228, emissiveIntensity: 0.38 });
  const lampGlass = mat({ color: 0xf2ede4, roughness: 0.3, emissive: 0xfff0dc, emissiveIntensity: 1.15 });
  const ceilLamp = mat({ color: 0xf4f1ea, roughness: 0.35, emissive: 0xfff2e2, emissiveIntensity: 0.9 });
  /* ---------- room shell (inner faces at local x 8.2/10.6, z -1.3/1.3, y 0/2.4) ---------- */
  const P = { parent: bathG, cast: false };
  plane(2.4, 2.6, floorM, CX, 0.003, 0, { ...P, rx: -Math.PI / 2 });
  plane(2.4, 2.6, ceilM, CX, H, 0, { ...P, rx: Math.PI / 2 });
  plane(2.4, 2.4, wallMat(0, 0, 2.4, 2.4), CX, 1.2, Z2, { ...P, ry: Math.PI });       // south (door wall)
  plane(2.6, 2.4, wallMat(0, 0, 2.6, 2.4), X1, 1.2, 0, { ...P, ry: Math.PI / 2 });    // west (sink wall)
  plane(2.6, 2.4, wallMat(0, 0, 2.6, 2.4), X2, 1.2, 0, { ...P, ry: -Math.PI / 2 });   // east (shower wall)
  // north wall: small high window centred above the toilet (opening x 8.65..9.25, y 1.52..2.10)
  const NWX1 = 8.65, NWX2 = 9.25, NWY1 = 1.52, NWY2 = 2.10, NWCX = (NWX1 + NWX2) / 2, NWCY = (NWY1 + NWY2) / 2;
  plane(NWX1 - X1, 2.4, wallMat(0.0, 0.0, NWX1 - X1, 2.4), (X1 + NWX1) / 2, 1.2, Z1, P);
  plane(X2 - NWX2, 2.4, wallMat(NWX2 - X1, 0.0, X2 - NWX2, 2.4), (NWX2 + X2) / 2, 1.2, Z1, P);
  plane(NWX2 - NWX1, NWY1, wallMat(NWX1 - X1, 0.0, NWX2 - NWX1, NWY1), NWCX, NWY1 / 2, Z1, P);
  plane(NWX2 - NWX1, 2.4 - NWY2, wallMat(NWX1 - X1, NWY2, NWX2 - NWX1, 2.4 - NWY2), NWCX, (NWY2 + 2.4) / 2, Z1, P);
  // daylight + bare tree branches outside the window
  plane(0.96, 0.86, new THREE.MeshBasicMaterial({ map: bathOutTex, fog: false, toneMapped: false }), NWCX, NWCY, -1.46, { parent: bathG, cast: false, recv: false });
  // window frame: slim white casement inside the reveal + centre mullion + interior sill
  rbox(0.055, NWY2 - NWY1 + 0.04, 0.06, 0.008, frameM, NWX1 + 0.0275, NWCY, -1.285, P);
  rbox(0.055, NWY2 - NWY1 + 0.04, 0.06, 0.008, frameM, NWX2 - 0.0275, NWCY, -1.285, P);
  rbox(NWX2 - NWX1, 0.055, 0.06, 0.008, frameM, NWCX, NWY2 - 0.0275, -1.285, P);
  rbox(NWX2 - NWX1, 0.055, 0.06, 0.008, frameM, NWCX, NWY1 + 0.0275, -1.285, P);
  rbox(0.03, NWY2 - NWY1 - 0.09, 0.045, 0.006, frameM, NWCX, NWCY, -1.285, P);
  rbox(NWX2 - NWX1 + 0.10, 0.028, 0.10, 0.006, frameM, NWCX, NWY1 - 0.022, -1.27, P);
  // glass pane
  plane(NWX2 - NWX1 - 0.08, NWY2 - NWY1 - 0.08, new THREE.MeshBasicMaterial({ color: 0xbfd6e6, transparent: true, opacity: 0.10, depthWrite: false, fog: false }), NWCX, NWCY, -1.30, P);
  /* ---------- door inside the bathroom (portal back to the bedroom) ---------- */
  rbox(0.80, 1.98, 0.045, 0.008, doorSlabM, 9.05, 1.0, 1.270, P);
  rbox(0.07, 2.09, 0.035, 0.008, trimM, 8.60, 1.045, 1.283, P);
  rbox(0.07, 2.09, 0.035, 0.008, trimM, 9.50, 1.045, 1.283, P);
  rbox(0.97, 0.07, 0.035, 0.008, trimM, 9.05, 2.075, 1.283, P);
  for (const yy of [1.03, 0.925]) cyl(0.024, 0.024, 0.02, darkHardware, 8.72, yy, 1.235, { parent: bathG, rx: Math.PI / 2, cast: false });
  rbox(0.115, 0.02, 0.02, 0.006, darkHardware, 8.77, 1.03, 1.215, P);
  // wall light switch by the door + shaver socket by the window
  rbox(0.088, 0.088, 0.014, 0.004, whitePlastic, 9.62, 1.28, 1.288, P);
  box(0.026, 0.042, 0.012, mat({ color: 0xf2f0ea, roughness: 0.48 }), 9.62, 1.28, 1.279, P);
  rbox(0.13, 0.085, 0.018, 0.005, whitePlastic, 9.62, 1.30, -1.288, P);
  for (const ox of [-0.032, 0.032]) box(0.02, 0.028, 0.01, mat({ color: 0x2a2c2f, roughness: 0.6 }), 9.62 + ox, 1.30, -1.278, P);
  /* ---------- sink + vanity + chrome mirror cabinet + wall lamp (west wall) ---------- */
  rbox(0.42, 0.13, 0.44, 0.06, ceramic, 8.44, 0.84, 0.28, P);                 // basin
  rbox(0.30, 0.016, 0.30, 0.05, mat({ color: 0xdde2e4, roughness: 0.12 }), 8.45, 0.905, 0.28, P); // basin recess look
  rbox(0.36, 0.50, 0.38, 0.012, cabM, 8.40, 0.50, 0.28, P);                    // vanity cabinet
  rbox(0.006, 0.44, 0.012, 0.002, mat({ color: 0x8d9094, roughness: 0.5 }), 8.578, 0.49, 0.28, P);
  rbox(0.022, 0.014, 0.16, 0.006, chrome, 8.596, 0.64, 0.28, P);
  cyl(0.018, 0.02, 0.06, chrome, 8.28, 0.925, 0.28, { parent: bathG });       // tap base
  rbox(0.13, 0.024, 0.028, 0.008, chrome, 8.35, 0.965, 0.28, P);              // tap spout
  cyl(0.011, 0.011, 0.03, chrome, 8.41, 0.948, 0.28, { parent: bathG });
  cyl(0.026, 0.026, 0.13, plasticW, 8.31, 0.972, 0.10, { parent: bathG });    // soap dispenser
  cyl(0.02, 0.02, 0.05, chrome, 8.31, 1.06, 0.10, { parent: bathG });
  // chrome-framed mirror with rounded top + wall lamp above
  rbox(0.03, 0.72, 0.42, 0.008, mat({ color: 0x50545a, roughness: 0.5, metalness: 0.4 }), 8.222, 1.55, 0.28, P);
  plane(0.40, 0.58, mirrorM, 8.243, 1.53, 0.28, { ...P, ry: Math.PI / 2 });
  mesh(new THREE.CircleGeometry(0.20, 24, 0, Math.PI), mirrorM, 8.246, 1.82, 0.28, { parent: bathG, ry: Math.PI / 2, cast: false });
  mesh(new THREE.TorusGeometry(0.21, 0.012, 8, 24, Math.PI), chrome, 8.236, 1.82, 0.28, { parent: bathG, ry: Math.PI / 2, cast: false });
  rbox(0.024, 0.024, 0.424, 0.004, chrome, 8.236, 1.235, 0.28, P);
  rbox(0.024, 0.58, 0.024, 0.004, chrome, 8.236, 1.53, 0.082, P);
  rbox(0.024, 0.58, 0.024, 0.004, chrome, 8.236, 1.53, 0.478, P);
  rbox(0.02, 0.10, 0.06, 0.006, chrome, 8.215, 2.04, 0.28, P);
  rbox(0.12, 0.018, 0.018, 0.006, chrome, 8.27, 2.06, 0.28, P);
  cyl(0.038, 0.038, 0.24, lampGlass, 8.33, 2.03, 0.28, { parent: bathG, rx: Math.PI / 2, cast: false });
  const ml = new THREE.PointLight(0xffe8cf, 0.3, 2.8, 2); ml.position.set(8.46, 2.0, 0.28); bathG.add(ml);
  /* ---------- toilet (north wall) ---------- */
  rbox(0.36, 0.34, 0.14, 0.035, ceramic, 8.95, 0.73, -1.21, P);              // cistern
  rbox(0.37, 0.03, 0.15, 0.012, ceramic, 8.95, 0.915, -1.21, P);
  rbox(0.055, 0.012, 0.03, 0.004, chrome, 8.95, 0.936, -1.21, P);
  rbox(0.26, 0.40, 0.34, 0.06, ceramic, 8.95, 0.20, -1.03, P);               // pedestal
  rbox(0.36, 0.14, 0.46, 0.14, ceramic, 8.95, 0.42, -0.94, P);               // bowl
  rbox(0.35, 0.03, 0.45, 0.12, ceramic, 8.95, 0.505, -0.94, P);              // seat
  rbox(0.34, 0.025, 0.44, 0.11, ceramic, 8.95, 0.533, -0.94, P);             // lid (closed)
  for (const ox of [-0.10, 0.10]) cyl(0.014, 0.014, 0.025, chrome, 8.95 + ox, 0.525, -1.145, { parent: bathG });
  cyl(0.055, 0.055, 0.10, towelW, 8.62, 0.70, -1.235, { parent: bathG, rz: Math.PI / 2, cast: false }); // toilet roll
  rbox(0.02, 0.02, 0.07, 0.004, chrome, 8.60, 0.70, -1.27, P);
  /* ---------- black shelf unit with white towels (between sink and toilet) ---------- */
  for (const px of [8.275, 8.515]) for (const pz of [-0.63, -0.27]) rbox(0.022, 0.94, 0.022, 0.004, blackM, px, 0.47, pz, P);
  for (const sy of [0.26, 0.60, 0.93]) rbox(0.28, 0.024, 0.40, 0.006, blackM, 8.39, sy, -0.45, P);
  cyl(0.05, 0.05, 0.30, towelW, 8.39, 0.685, -0.45, { parent: bathG, rx: Math.PI / 2 });
  rbox(0.22, 0.075, 0.28, 0.02, towelW, 8.39, 0.985, -0.45, P);
  rbox(0.20, 0.05, 0.24, 0.015, towelW, 8.39, 0.312, -0.45, P);
  /* ---------- shower: rod, printed curtain, rain head + rail + mixer + hose on the east wall ---------- */
  cyl(0.014, 0.014, 2.50, chrome, 9.72, 2.06, 0, { parent: bathG, rx: Math.PI / 2 });
  rbox(0.05, 0.05, 0.03, 0.008, chrome, 9.72, 2.06, -1.28, P);
  rbox(0.05, 0.05, 0.03, 0.008, chrome, 9.72, 2.06, 1.28, P);
  const curtainGeo = new THREE.PlaneGeometry(1.25, 1.86, 28, 3);
  { const p = curtainGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const k = 1 - (y + 0.93) / 1.86; p.setZ(i, (Math.sin(x * 26) * 0.026 + Math.sin(x * 11 + 1.3) * 0.030) * (0.55 + k * 0.6)); } curtainGeo.computeVertexNormals(); }
  mesh(curtainGeo, mat({ map: curtainTex, roughness: 0.92, side: THREE.DoubleSide, bumpMap: fabricBump, bumpScale: 0.0025 }), 9.70, 1.09, -0.22, { parent: bathG, ry: -Math.PI / 2, cast: false });
  for (let i = 0; i < 10; i++) mesh(new THREE.TorusGeometry(0.026, 0.006, 6, 12), chrome, 9.72, 2.06, -0.80 + i * 0.128, { parent: bathG, cast: false });
  cyl(0.015, 0.015, 1.05, chrome, 10.565, 1.42, 0.45, { parent: bathG });
  tube([[10.59, 2.02, 0.45], [10.50, 2.05, 0.45], [10.40, 2.00, 0.45]], 0.014, chrome, { parent: bathG });
  rbox(0.22, 0.024, 0.22, 0.03, chrome, 10.38, 1.99, 0.45, P);
  rbox(0.19, 0.012, 0.19, 0.026, mat({ color: 0x9a9da4, roughness: 0.35, metalness: 0.8 }), 10.38, 1.978, 0.45, P);
  rbox(0.05, 0.04, 0.03, 0.008, chrome, 10.56, 1.42, 0.45, P);
  cyl(0.026, 0.016, 0.18, chrome, 10.53, 1.40, 0.45, { parent: bathG, rz: 0.22 });
  rbox(0.07, 0.09, 0.18, 0.02, chrome, 10.565, 0.98, 0.45, P);
  rbox(0.05, 0.018, 0.06, 0.006, chrome, 10.53, 1.035, 0.45, P);
  tube([[10.55, 0.93, 0.45], [10.50, 0.70, 0.50], [10.46, 0.85, 0.57], [10.51, 1.12, 0.50], [10.53, 1.30, 0.45]], 0.008, steel, { parent: bathG });
  cyl(0.055, 0.055, 0.004, steel, 10.12, 0.007, 0.25, { parent: bathG, cast: false }); // floor drain
  /* ---------- corner shelf with shower bottles, dark towel, white shower stool ---------- */
  rbox(0.26, 0.014, 0.26, 0.006, chrome, 10.45, 1.33, -1.14, P);
  for (const [bx, bz] of [[10.33, -1.26], [10.57, -1.26], [10.57, -1.02]]) rbox(0.012, 0.014, 0.014, 0.003, chrome, bx, 1.33, bz, P);
  cyl(0.028, 0.028, 0.17, mat({ color: 0xb03024, roughness: 0.35 }), 10.46, 1.422, -1.17, { parent: bathG });
  cyl(0.03, 0.03, 0.16, mat({ color: 0x2b6ea8, roughness: 0.35 }), 10.38, 1.417, -1.13, { parent: bathG });
  cyl(0.024, 0.024, 0.2, mat({ color: 0xa8c8e0, roughness: 0.3 }), 10.51, 1.437, -1.07, { parent: bathG });
  cyl(0.012, 0.012, 0.52, chrome, 10.18, 1.38, 1.265, { parent: bathG, rz: Math.PI / 2 });
  rbox(0.05, 0.05, 0.03, 0.008, chrome, 9.92, 1.38, 1.28, P);
  rbox(0.05, 0.05, 0.03, 0.008, chrome, 10.44, 1.38, 1.28, P);
  rbox(0.46, 0.72, 0.035, 0.012, towelD, 10.18, 1.00, 1.245, P);
  rbox(0.46, 0.04, 0.075, 0.018, towelD, 10.18, 1.375, 1.255, P);
  rbox(0.30, 0.04, 0.30, 0.06, plasticW, 10.12, 0.42, -0.82, P);
  for (const [lx, lz] of [[10.01, -0.93], [10.23, -0.93], [10.01, -0.71], [10.23, -0.71]]) cyl(0.014, 0.018, 0.42, plasticW, lx, 0.21, lz, { parent: bathG });
  /* ---------- ceiling light + lights ---------- */
  rbox(0.34, 0.03, 0.34, 0.06, ceilLamp, CX, 2.385, 0.15, P);
  const cl = new THREE.PointLight(0xfff0dd, 0.74, 5.4, 2); cl.position.set(CX, 2.12, 0.05); bathG.add(cl);
  const wl2 = new THREE.PointLight(0xe8f1ff, 0.45, 3.8, 2); wl2.position.set(8.95, 1.78, -0.86); bathG.add(wl2);
})();
/* ---------- bathroom colliders (local units, scaled by addColS) ---------- */
addColS(8.20, -0.10, 8.72, 0.56, 0.92);   // sink + vanity
addColS(8.20, -0.68, 8.58, -0.22, 1.05);  // black shelf unit
addColS(8.74, -1.30, 9.16, -0.64, 0.92);  // toilet
addColS(9.96, -0.98, 10.28, -0.66, 0.46); // shower stool
/* ---------- portal transition: fade + clean teleport (yaw, pitch, ground, combat state) ---------- */
let bathFadeEl = null, bathBusy = false, bathLock = 0;
function bathFadeNode() {
  if (bathFadeEl) return bathFadeEl;
  const d = document.createElement('div'); d.id = 'bath-fade';
  d.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:70;transition:opacity .16s ease';
  document.body.appendChild(d); bathFadeEl = d; return d;
}
function bathSnap(x, z, yaw) {
  player.x = x; player.z = z; player.yaw = yaw; player.pitch = -0.02;
  player.vx = player.vz = 0; player.y = 0; player.vy = 0; player.onGround = true; yVis = 0;
  seated = false; sitBlend = 0;
  MOVE.blocking = false; MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.guardBreak = 0;
  if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.atk) FIGHT.atk.on = false;
  camShake = 0;
  applyPose();
  if (typeof mpSendState === 'function') { try { mpSendState(); } catch (e) { } }
}
function bathTeleport(sp) {
  if (bathBusy) return;
  bathBusy = true; bathLock = 1.1;
  const el = bathFadeNode();
  el.style.opacity = '1';
  if (typeof sfx === 'function') sfx('door', 0.85);
  setTimeout(() => {
    bathSnap(sp.x, sp.z, sp.yaw);
    if (typeof sfx === 'function') sfx('step', 0.6);
    setTimeout(() => { el.style.opacity = '0'; bathBusy = false; }, 60);
  }, 170);
}
function inBath() { return player.x > BATH.x1 && player.x < BATH.x2 && player.z > BATH.z1 && player.z < BATH.z2; }
function nearBedBathDoor() {
  if (seated) return false;
  const K = WORLD_SCALE;
  return Math.hypot(player.x - BATH_DOOR.bed.cx, player.z - BATH_DOOR.bed.cz) < 1.05 * K && player.z < 1.88 * K && lookingAt(BATH_DOOR.bed.cx, 1.2, BATH_DOOR.bed.cz, 0.66);
}
function nearBathExit() {
  if (seated) return false;
  const K = WORLD_SCALE;
  return player.x > BATH.x1 && player.x < BATH.x2 && Math.abs(player.x - BATH_DOOR.bath.cx) < 0.62 * K && player.z < BATH.z2 && player.z > (1.3 - 0.62) * K && lookingAt(BATH_DOOR.bath.cx, 1.2, BATH_DOOR.bath.cz, 0.6);
}
function bathPrompt() {
  if (bathBusy) return '';
  const m = IS_MOBILE;
  if (nearBedBathDoor()) return m ? 'TAP USE — ENTER BATHROOM' : 'E — enter the bathroom';
  if (nearBathExit()) return m ? 'TAP USE — LEAVE BATHROOM' : 'E — go back to the bedroom';
  return '';
}
function enterBath() {
  if (!nearBedBathDoor() || bathBusy || bathLock > 0) return false;
  bathTeleport(BATH_SPAWN.bathIn); return true;
}
function exitBath() {
  if (!nearBathExit() || bathBusy || bathLock > 0) return false;
  bathTeleport(BATH_SPAWN.bedOut); return true;
}
function interactBathroom() { return enterBath() || exitBath(); }
// stepping through either door also triggers the portal
function bathFrame(dt) {
  if (bathLock > 0) bathLock = Math.max(0, bathLock - dt);
  if (!playing || seated || bathBusy || bathLock > 0) return;
  const K = WORLD_SCALE;
  if (inBath()) {
    if (Math.abs(player.x - BATH_DOOR.bath.cx) < 0.40 * K && player.z > 0.80 * K) bathTeleport(BATH_SPAWN.bedOut);
  } else if (Math.abs(player.x - BATH_DOOR.bed.cx) < 0.40 * K && player.z > 1.38 * K && player.z < 1.85 * K) {
    bathTeleport(BATH_SPAWN.bathIn);
  }
}

window.__bath = {
  BATH, BATH_DOOR, BATH_SPAWN, inBath, nearBedBathDoor, nearBathExit, bathPrompt, enterBath, exitBath, interactBathroom,
  state: () => ({ inBath: inBath(), busy: bathBusy, lock: +bathLock.toFixed(2), x: +player.x.toFixed(2), z: +player.z.toFixed(2), yaw: +player.yaw.toFixed(2) }),
  teleport: (x, z, yaw) => bathSnap(x, z, yaw)
};
window.__living = {
  LIVING, DOOR, BATH, doorOpen: () => DOOR.open, toggleDoor: interactDoor, doorPrompt, nearDoor,
  state: () => ({ open: DOOR.open, k: +DOOR.k.toFixed(2), closed: DOOR.collider ? !DOOR.collider.off : null })
};
