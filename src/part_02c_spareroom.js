/* ================= SPARE GAME ROOM (behind the hallway south door, x 5.75) =================
   Hand-sketched room mapped from the drawing (viewed from the door, looking +z / south):
     far (south) wall + left wall corner (+x, +z) : L-SHAPED DESK wrapping the corner:
        main run along the far wall (MONITOR, KEYBOARD, MOUSE, headset, drawer pedestal) +
        return wing along the LEFT wall (PS4); WINDOW on the far wall centre-left
     right wall (-x) far end  : TALL STANDING BOOKCASE (5 levels, stocked)
     right wall (-x) near door: BED with two pillows (head against the north wall)
     centre-right floor       : BOX WITH RANDOM STUFF
   Room interior (design units, livingG / worldRoot scale x1.25): x 3.85..6.95, z 3.80..6.90, h 2.4.
   Real hinged door in the hallway south wall gap x 5.36..6.14 (built in part_02b): hinge on the east
   jamb, swings INTO the room (+z) with the same spring sim as the cream living-room door. */
const SPARE = { x1: 3.85 * WORLD_SCALE, x2: 6.95 * WORLD_SCALE, z1: 3.80 * WORLD_SCALE, z2: 6.90 * WORLD_SCALE, h: 2.4 * WORLD_SCALE, cx: 5.40 * WORLD_SCALE, cz: 5.35 * WORLD_SCALE };
const SPARE_WAY = { x1: 5.36 * WORLD_SCALE, x2: 6.14 * WORLD_SCALE, z1: 3.70 * WORLD_SCALE, z2: 3.86 * WORLD_SCALE };
const SPARE_DOOR = { open: false, k: 0, vel: 0, bumpCd: -9, pivot: null, collider: null, cx: 5.75 * WORLD_SCALE, cz: 3.75 * WORLD_SCALE };

/* ---------- spare-room game state (PS4 power + monitor screen / monitor-punch trigger for part_23 D4N1GX-48) ----------
   USE on the PS4 powers it on (blue LED wakes + blinks, fan/boot cue, monitor lights up), then PUNCHING the monitor
   (a melee hit landing on the screen) cracks it open and hands off to window.__d4Stage.beginSuck(). */
const SG = {
  ps4On: false, busy: false, bootT: -1, punches: 0,
  ledMat: null, ps4Light: null, screenM: null, screenTex: null, screenCtx: null, screenW: 0, screenH: 0, screenDraw: null, monL: null,
  cracks: [], roomSpot: null, trophyG: null, trophy: false,
  // world-space monitor screen centre (design 6.08 / y 1.1125 / 6.73, livingG is scaled by WORLD_SCALE)
  monitorWorld: { x: 6.08 * WORLD_SCALE, y: (0.7575 + 0.17 + 0.185) * WORLD_SCALE, z: 6.73 * WORLD_SCALE },
  ps4World: { x: 6.64 * WORLD_SCALE, y: 0.80 * WORLD_SCALE, z: 6.07 * WORLD_SCALE }
};
/* pre-computed glowing crack polylines radiating from the impact point (screen space 512×288) */
(() => {
  let seed = 0x51c0de;
  const rn = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const W = 512, H = 288, ox = W * 0.46, oy = H * 0.42;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + (rn() - 0.5) * 0.5;
    const len = 190 + rn() * 230, segs = 5 + Math.floor(rn() * 5);
    const pts = [[ox, oy]];
    let x = ox, y = oy, ang = a;
    for (let s = 0; s < segs; s++) {
      ang += (rn() - 0.5) * 0.75;
      x += Math.cos(ang) * len / segs; y += Math.sin(ang) * len / segs * 0.72;
      x = Math.max(4, Math.min(W - 4, x)); y = Math.max(4, Math.min(H - 4, y));
      pts.push([x, y]);
      if (rn() < 0.35 && pts.length < 11) pts.push([x + (rn() - 0.5) * 16, y + (rn() - 0.5) * 16]);
    }
    SG.cracks.push({ pts, d: rn() * 0.42, len: 0.28 + rn() * 0.3, w: 1.6 + rn() * 2.6 });
  }
})();

/* ---------- real hinged door slab (room-side casing, pivot, panels, brass lever, hinges, collider) ---------- */
(() => {
  const w = 0.76, h = 2.0;
  const trimM = P2.paint('halldoortrim', 0xf2f0ea, { roughness: 0.52 });
  const whiteM = P2.paint('halldoor', 0xeceae4, { roughness: 0.55 });
  const panelM = P2.paint('halldoorpanel', 0xe2e0da, { roughness: 0.56 });
  const brass = P2.metal('hallbrass', 0xb9a57a, { metalness: 0.82 });
  const gapM = P2.rubber('doorshadow', 0x0e0d0d, { roughness: 0.9 });
  // room-side casing (hallway-side casing, jamb lining and threshold live in part_02b)
  rbox(0.07, 2.11, 0.05, 0.008, trimM, 5.325, 1.055, 3.812, { parent: livingG, cast: false });
  rbox(0.07, 2.11, 0.05, 0.008, trimM, 6.175, 1.055, 3.812, { parent: livingG, cast: false });
  rbox(0.92, 0.07, 0.05, 0.008, trimM, 5.75, 2.085, 3.812, { parent: livingG, cast: false });
  // hinge pivot on the east jamb (x 6.14), slab extends toward -x and swings toward +z when rotated +ry
  const pivot = new THREE.Group(); pivot.position.set(6.14, 0, 3.752); livingG.add(pivot);
  rbox(w, h - 0.02, 0.042, 0.008, whiteM, -w / 2, (h - 0.02) / 2 + 0.006, 0, { parent: pivot });
  box(w - 0.06, 0.012, 0.012, gapM, -w / 2, 0.012, 0, { parent: pivot, cast: false });
  // recessed panels + brass lever handles + lock rosettes on both faces
  for (const fz of [-1, 1]) {
    rbox(0.56, 0.70, 0.012, 0.006, panelM, -w / 2, 1.46, fz * 0.023, { parent: pivot, cast: false });
    rbox(0.56, 0.70, 0.012, 0.006, panelM, -w / 2, 0.54, fz * 0.023, { parent: pivot, cast: false });
    for (const hy of [1.0, 0.915]) cyl(0.022, 0.022, 0.02, brass, -0.685, hy, fz * 0.026, { rx: Math.PI / 2, parent: pivot, seg: 12 });
    rbox(0.11, 0.016, 0.016, 0.004, brass, -0.635, 1.0, fz * 0.046, { parent: pivot, cast: false });
    box(0.014, 0.014, 0.024, brass, -0.685, 1.0, fz * 0.036, { parent: pivot, cast: false });
  }
  // three brass hinge barrels along the pivot edge
  for (const hy of [0.35, 1.0, 1.65]) cyl(0.011, 0.011, 0.11, brass, 0.002, hy, 0.0, { parent: pivot, cast: false, seg: 10 });
  SPARE_DOOR.pivot = pivot;
  SPARE_DOOR.collider = { x1: 5.35 * WORLD_SCALE, x2: 6.15 * WORLD_SCALE, z1: 3.69 * WORLD_SCALE, z2: 3.87 * WORLD_SCALE, top: 3.0, off: false };
  colliders.push(SPARE_DOOR.collider);
})();
function nearSpareDoor() {
  if (seated) return false;
  return Math.hypot(player.x - SPARE_DOOR.cx, player.z - SPARE_DOOR.cz) < 1.5 && lookingAt(SPARE_DOOR.cx, 1.22, SPARE_DOOR.cz, 0.55);
}
function spareDoorPrompt() {
  if (!nearSpareDoor()) return '';
  const open = SPARE_DOOR.open;
  return IS_MOBILE ? (open ? 'TAP USE — CLOSE DOOR' : 'TAP USE — OPEN DOOR') : (open ? 'E — close the game room door' : 'E — open the game room door');
}
function interactSpareDoor() {
  if (!nearSpareDoor()) return false;
  SPARE_DOOR.open = !SPARE_DOOR.open;
  if (typeof sfx === 'function') sfx('door');
  return true;
}
/* same spring + momentum sim as the cream living-room door, fixed timestep so it is frame-rate independent */
function spareDoorStep(dt) {
  const tgt = SPARE_DOOR.open ? 1 : 0;
  const stiff = 46, damp = 10;
  if (!SPARE_DOOR.open && SPARE_DOOR.k < 0.02 && playing && !seated && typeof totalT === 'number' && totalT - SPARE_DOOR.bumpCd > 0.7) {
    const dx = player.x - SPARE_DOOR.cx, dz = player.z - SPARE_DOOR.cz;
    if (Math.abs(dx) < 0.46 * WORLD_SCALE && Math.abs(dz) < 0.30 * WORLD_SCALE && Math.hypot(player.vx, player.vz) > 1.45) {
      SPARE_DOOR.bumpCd = totalT; SPARE_DOOR.vel = 1.35;
      if (typeof sfx === 'function') sfx('door', 0.4);
    }
  }
  SPARE_DOOR.vel += ((tgt - SPARE_DOOR.k) * stiff - SPARE_DOOR.vel * damp) * dt;
  SPARE_DOOR.k += SPARE_DOOR.vel * dt;
  if (SPARE_DOOR.k < 0) { SPARE_DOOR.k = 0; SPARE_DOOR.vel = 0; }
  else if (SPARE_DOOR.k > 1) { SPARE_DOOR.k = 1; SPARE_DOOR.vel = 0; }
  else if (Math.abs(tgt - SPARE_DOOR.k) < 0.002 && Math.abs(SPARE_DOOR.vel) < 0.03) { SPARE_DOOR.k = tgt; SPARE_DOOR.vel = 0; }
  if (SPARE_DOOR.pivot) SPARE_DOOR.pivot.rotation.y = SPARE_DOOR.k * 1.42;
  if (SPARE_DOOR.collider) SPARE_DOOR.collider.off = SPARE_DOOR.k > 0.55 || SPARE_DOOR.open;
}
const SPARE_DOOR_FIXED = 1 / 120; let spareDoorAcc = 0;
function spareDoorTick(dt) {
  spareDoorAcc = Math.min(spareDoorAcc + Math.max(0, dt), 0.1);
  let n = 0;
  while (spareDoorAcc >= SPARE_DOOR_FIXED && n < 12) { spareDoorStep(SPARE_DOOR_FIXED); spareDoorAcc -= SPARE_DOOR_FIXED; n++; }
  if (n >= 12) spareDoorAcc = 0;
}

/* ---------- room shell: floor / ceiling / walls / skirting / window / lights ---------- */
(() => {
  const X1 = 3.85, X2 = 6.95, Z1 = 3.80, Z2 = 6.90, H = 2.4, CX = 5.40, CZ = 5.35;
  const wallM = P2.M('livwall', { color: 0xd7d1c4, roughness: 1, metalness: 0, bumpMap: plasterBump, bumpScale: 0.008, roughnessMap: plasterORM, aoMap: plasterORM, aoMapIntensity: 0.35 });
  const ceilM = P2.M('livceil', { color: 0xe9e6df, roughness: 1, metalness: 0, roughnessMap: plasterORM });
  const skirtM = P2.paint('livskirt', 0xe4dfd4, { roughness: 0.58 });
  const frM = P2.paint('livwinframe', 0xf0ede6, { roughness: 0.52 });
  const darkHardware = P2.metal('livhardware', 0x352a22, { metalness: 0.72 });
  // oak plank floor (same texture as the bedroom, repeats scaled to the 3.3 x 3.3 slab incl. the doorway strip) + ceiling
  const sFloorTex = floorTex.clone(); sFloorTex.repeat.set(1.9, 1.9); sFloorTex.needsUpdate = true;
  const sFloorORM = floorORM.clone(); sFloorORM.repeat.set(1.9, 1.9); sFloorORM.needsUpdate = true;
  mesh(new THREE.PlaneGeometry(3.3, 3.3), P2.M('sparefloor', { map: sFloorTex, roughness: 1.0, metalness: 0.02, roughnessMap: sFloorORM, metalnessMap: sFloorORM, aoMap: sFloorORM, aoMapIntensity: 0.55, bumpMap: P2.weaveB, bumpScale: 0.003 }), 5.40, 0.001, 5.35, { rx: -Math.PI / 2, parent: livingG, cast: false });
  mesh(new THREE.PlaneGeometry(3.3, 3.3), ceilM, 5.40, H, 5.35, { rx: Math.PI / 2, parent: livingG, cast: false });
  // walls (north wall = split hallway south wall from part_02b)
  box(0.1, H, 3.3, wallM, 7.0, H / 2, 5.35, { parent: livingG });          // east (left when entering)
  box(0.1, H, 3.3, wallM, 3.80, H / 2, 5.35, { parent: livingG });         // west (right when entering)
  // far (south) wall with the window opening x 4.75..5.95, y 0.95..2.05
  box(1.0, H, 0.1, wallM, 4.25, H / 2, 6.95, { parent: livingG });
  box(1.1, H, 0.1, wallM, 6.50, H / 2, 6.95, { parent: livingG });
  box(1.2, 0.95, 0.1, wallM, 5.35, 0.475, 6.95, { parent: livingG });
  box(1.2, 0.35, 0.1, wallM, 5.35, 2.225, 6.95, { parent: livingG, cast: false });
  // skirting boards
  rbox(0.02, 0.09, 3.0, 0.004, skirtM, 6.94, 0.045, 5.35, { parent: livingG, cast: false });
  rbox(0.02, 0.09, 3.0, 0.004, skirtM, 3.86, 0.045, 5.35, { parent: livingG, cast: false });
  rbox(3.06, 0.09, 0.02, 0.004, skirtM, 5.40, 0.045, 6.89, { parent: livingG, cast: false });
  rbox(1.44, 0.09, 0.02, 0.004, skirtM, 4.61, 0.045, 3.81, { parent: livingG, cast: false });
  rbox(0.76, 0.09, 0.02, 0.004, skirtM, 6.54, 0.045, 3.81, { parent: livingG, cast: false });
  // wall-floor ambient-occlusion strips around the room perimeter
  P2.soft(3.0, 0.28, 5.40, 6.75, 0.55, 0.0036, livingG);
  P2.soft(0.28, 3.0, 6.80, 5.35, 0.55, 0.0036, livingG);
  P2.soft(0.28, 3.0, 4.00, 5.35, 0.55, 0.0036, livingG);
  P2.soft(1.40, 0.26, 4.60, 3.94, 0.55, 0.0036, livingG);
  P2.soft(0.72, 0.26, 6.54, 3.94, 0.55, 0.0036, livingG);
  // light switch plate right of the door (room side)
  rbox(0.088, 0.088, 0.014, 0.004, P2.plastic('hallswitch', 0xf0eee8, { roughness: 0.42 }), 6.32, 1.26, 3.808, { parent: livingG, cast: false });
  rbox(0.026, 0.042, 0.012, 0.004, P2.plastic('hallkey', 0xf6f4ee, { roughness: 0.46 }), 6.32, 1.26, 3.820, { parent: livingG, cast: false });

  /* window on the far wall: evening city backdrop outside, white PVC frame, glass, mullion, interior sill */
  plane(2.1, 1.75, new THREE.MeshBasicMaterial({ map: outsideTex, fog: false, toneMapped: false }), 5.35, 1.55, 7.34, { ry: Math.PI, parent: livingG, cast: false, recv: false });
  plane(1.2, 1.1, P2.M('spareglass', { color: 0x9fb6d0, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.14, depthWrite: false }), 5.35, 1.50, 6.955, { ry: Math.PI, parent: livingG, cast: false, recv: false });
  rbox(0.06, 1.2, 0.06, 0.008, frM, 4.74, 1.50, 6.93, { parent: livingG, cast: false });
  rbox(0.06, 1.2, 0.06, 0.008, frM, 5.96, 1.50, 6.93, { parent: livingG, cast: false });
  rbox(1.28, 0.06, 0.06, 0.008, frM, 5.35, 2.07, 6.93, { parent: livingG, cast: false });
  rbox(1.28, 0.06, 0.06, 0.008, frM, 5.35, 0.93, 6.93, { parent: livingG, cast: false });
  rbox(0.04, 1.08, 0.05, 0.006, frM, 5.35, 1.50, 6.93, { parent: livingG, cast: false });
  rbox(1.18, 0.035, 0.045, 0.006, frM, 5.35, 1.66, 6.93, { parent: livingG, cast: false });
  rbox(1.36, 0.035, 0.14, 0.008, frM, 5.35, 0.945, 6.875, { parent: livingG, cast: false });
  rbox(0.022, 0.1, 0.03, 0.006, darkHardware, 5.40, 1.44, 6.90, { parent: livingG, cast: false });

  /* lighting: warm ceiling lamp + cool window fill + shadow-casting daylight spot from the window */
  cyl(0.13, 0.13, 0.018, P2.M('halllampbase', { color: 0xdcd6c8, roughness: 0.5, metalness: 0.1 }), CX, H - 0.009, CZ, { parent: livingG, cast: false, seg: 20 });
  cyl(0.115, 0.115, 0.032, P2.M('halllampglass', { color: 0xf3ecdc, roughness: 0.3, emissive: 0xfff0dc, emissiveIntensity: 0.52 }), CX, H - 0.026, CZ, { parent: livingG, cast: false, seg: 20 });
  const lampL = new THREE.PointLight(0xffe8d2, 0.28, 6.0, 2); lampL.position.set(CX, H - 0.24, CZ); livingG.add(lampL);
  const winFillL = new THREE.PointLight(0xdfe8ff, 0.19, 4.6, 2); winFillL.position.set(5.35, 1.62, 6.52); livingG.add(winFillL);
  const winSpot = new THREE.SpotLight(0xe8f0ff, 0.88, 7.2, 0.86, 0.68, 1.6);
  winSpot.position.set(5.35, 1.98, 6.84); winSpot.target.position.set(5.10, 0.1, 4.95); livingG.add(winSpot); livingG.add(winSpot.target);
  winSpot.castShadow = !IS_MOBILE; winSpot.shadow.mapSize.set(512, 512); winSpot.shadow.camera.near = 0.25; winSpot.shadow.camera.far = 10; winSpot.shadow.bias = -0.0005; winSpot.shadow.normalBias = 0.03; winSpot.shadow.radius = 2.5;
})();

/* ---------- L-shaped desk wrapping the far-left corner: main run along the far wall (monitor, keyboard,
   mouse, headset, drawer pedestal) + return wing along the left wall (PS4), flush at the same top height ---------- */
(() => {
  const TOP = 0.7575;                                        // desktop surface height (design units)
  const oakTop = P2.wood('sparedesktop', 0x9a6f48, { bumpScale: 0.004, aoMapIntensity: 0.45 });
  const oakDark = P2.wood('sparedeskapron', 0x7d5838, { bumpScale: 0.003 });
  const legM = P2.metal('diningleg', 0x1b1c20, { metalness: 0.6 });
  const footM = P2.rubber('diningfoot');
  /* --- desktops: main run x 5.45..6.95, z 6.28..6.90 on the far wall; wing x 6.33..6.95, z 5.70..6.28 on the left wall --- */
  rbox(1.50, 0.045, 0.62, 0.02, oakTop, 6.20, 0.735, 6.59, { parent: livingG });        // main run
  rbox(0.62, 0.045, 0.58, 0.02, oakTop, 6.64, 0.735, 5.99, { parent: livingG });        // return wing
  // aprons under the front edges
  rbox(0.98, 0.07, 0.035, 0.008, oakDark, 6.40, 0.688, 6.325, { parent: livingG, cast: false });
  rbox(0.035, 0.07, 0.55, 0.008, oakDark, 6.355, 0.688, 5.99, { parent: livingG, cast: false });
  // drawer pedestal cabinet under the far (right) end of the main run
  rbox(0.44, 0.68, 0.50, 0.015, oakDark, 5.69, 0.36, 6.58, { parent: livingG });
  box(0.38, 0.05, 0.44, P2.rubber('toekick'), 5.69, 0.025, 6.58, { parent: livingG, cast: false });
  for (const dy of [0.585, 0.385, 0.185]) {
    rbox(0.40, 0.172, 0.018, 0.006, oakTop, 5.69, dy, 6.325, { parent: livingG, cast: false });
    cyl(0.01, 0.01, 0.14, darkSteel, 5.69, dy + 0.05, 6.31, { rz: Math.PI / 2, parent: livingG, cast: false, seg: 10 });
  }
  // legs under the wing far end + the inside corner of the L
  for (const [lx, lz] of [[6.40, 5.775], [6.89, 5.775], [6.385, 6.33]]) {
    rbox(0.05, 0.71, 0.05, 0.008, legM, lx, 0.355, lz, { parent: livingG });
    cyl(0.026, 0.028, 0.014, footM, lx, 0.007, lz, { parent: livingG, seg: 8, cast: false });
  }
  // dark desk mat on the main run (under keyboard + mouse)
  rbox(0.84, 0.006, 0.36, 0.004, P2.rubber('deskmat', 0x1c1d22), 5.92, TOP + 0.002, 6.49, { parent: livingG, cast: false });
  // contact shadows under both runs
  P2.soft(1.10, 0.78, 6.38, 6.58, 0.56, 0.0044, livingG);
  P2.soft(0.78, 0.72, 6.62, 5.99, 0.56, 0.0044, livingG);

  /* monitor on the main run, centred near the corner, screen facing the room (-z) */
  const monBlack = P2.lam('sparemonblack', 0x0c0d10, { roughness: 0.36, metalness: 0.15 });
  const screenDraw = (g, w, h) => {
    g.globalCompositeOperation = 'source-over'; g.shadowBlur = 0;
    const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#1b2a5c'); bg.addColorStop(0.55, '#3a2a6a'); bg.addColorStop(1, '#12203c');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const rg = g.createRadialGradient(w * 0.55, h * 0.45, 10, w * 0.55, h * 0.45, w * 0.55); rg.addColorStop(0, 'rgba(120,160,255,.35)'); rg.addColorStop(1, 'rgba(120,160,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) { g.fillStyle = ['#e8c15a', '#6fb3e0', '#d96a5a', '#7ad08a', '#c9a0e8'][i]; g.fillRect(18, 22 + i * 44, 22, 22); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(14, 48 + i * 44, 30, 3); }
    g.fillStyle = 'rgba(18,22,34,.88)'; g.fillRect(140, 46, 300, 176);
    g.fillStyle = '#232a3d'; g.fillRect(140, 46, 300, 22);
    g.fillStyle = '#ff6a5a'; g.fillRect(150, 54, 7, 7); g.fillStyle = '#ffd25a'; g.fillRect(162, 54, 7, 7); g.fillStyle = '#6ad06a'; g.fillRect(174, 54, 7, 7);
    g.fillStyle = '#5c8df0'; g.fillRect(158, 86, 120, 10);
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(190,205,235,.5)'; g.fillRect(158, 112 + i * 20, 262 - i * 28, 7); }
    g.fillStyle = 'rgba(10,12,20,.9)'; g.fillRect(0, h - 26, w, 26);
    for (let i = 0; i < 6; i++) { g.fillStyle = ['#5c8df0', '#e8c15a', '#d96a5a', '#7ad08a', '#c9a0e8', '#6fb3e0'][i]; g.fillRect(24 + i * 30, h - 20, 16, 14); }
    g.fillStyle = 'rgba(255,255,255,.6)'; g.font = 'bold 11px Arial'; g.textAlign = 'right'; g.fillText('22:41', w - 14, h - 8);
  };
  const screenTex = canvasTex(512, 288, screenDraw);
  SG.screenTex = screenTex; SG.screenDraw = screenDraw; SG.screenW = 512; SG.screenH = 288;
  try { SG.screenCtx = screenTex.image.getContext('2d'); } catch (e) { SG.screenCtx = null; }
  const screenM = P2.M('sparescreen', { map: screenTex, roughness: 0.32, metalness: 0, emissive: 0xffffff, emissiveMap: screenTex, emissiveIntensity: 0.52 });
  SG.screenM = screenM;
  rbox(0.24, 0.016, 0.16, 0.012, monBlack, 6.08, TOP + 0.008, 6.72, { parent: livingG });
  rbox(0.055, 0.18, 0.035, 0.012, monBlack, 6.08, TOP + 0.10, 6.755, { parent: livingG, cast: false });
  const monG = new THREE.Group(); monG.position.set(6.08, TOP + 0.17, 6.73); monG.rotation.x = 0.07; livingG.add(monG);
  rbox(0.62, 0.37, 0.028, 0.01, monBlack, 0, 0.185, 0, { parent: monG });
  plane(0.588, 0.338, screenM, 0, 0.185, -0.0155, { ry: Math.PI, parent: monG, cast: false, recv: false });
  sph(0.004, P2.M('tvled', { color: 0x200404, emissive: 0xff3020, emissiveIntensity: 1.05, roughness: 0.3 }), 0.27, 0.02, -0.016, { parent: monG, ws: 8, hs: 6, cast: false, recv: false });
  const monL = new THREE.PointLight(0x88a6ff, 0.13, 2.0, 2); monL.position.set(6.08, TOP + 0.3, 6.5); livingG.add(monL);
  SG.monL = monL;

  /* PS4 console on the return wing near the corner (left of the monitor), front + blue LED strip facing the room (-x) */
  const ps4G = new THREE.Group(); ps4G.position.set(6.64, TOP, 6.07); ps4G.rotation.y = Math.PI / 2 - 0.12; livingG.add(ps4G);
  const ps4M = P2.lam('spareps4', 0x121317, { roughness: 0.3, metalness: 0.25 });
  rbox(0.30, 0.055, 0.27, 0.012, ps4M, 0, 0.036, 0, { parent: ps4G });
  rbox(0.27, 0.008, 0.24, 0.004, P2.lam('spareps4gloss', 0x1c1e24, { roughness: 0.12, metalness: 0.4 }), 0, 0.064, 0, { parent: ps4G, cast: false });
  const ps4LedM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.10, 0.30), toneMapped: false, fog: false });
  box(0.16, 0.008, 0.006, ps4LedM, 0, 0.038, -0.137, { parent: ps4G, cast: false, recv: false });
  SG.ledMat = ps4LedM;
  // power LED glow light (created once, intensity-driven only — never toggled .visible)
  const ps4L = new THREE.PointLight(0x3f8cff, 0, 2.4, 2); ps4L.position.set(6.64, TOP + 0.2, 5.92); livingG.add(ps4L);
  SG.ps4Light = ps4L;
  for (const fx of [-1, 1]) for (const fz of [-1, 1]) cyl(0.02, 0.024, 0.008, P2.rubber('toekick'), fx * 0.12, 0.004, fz * 0.10, { parent: ps4G, seg: 8, cast: false });
  // controller lying beside the console on the wing
  rbox(0.12, 0.03, 0.075, 0.022, P2.lam('sparectrl', 0x17181c, { roughness: 0.4 }), 6.60, TOP + 0.017, 5.83, { ry: 1.15, parent: livingG });
  for (const sx of [-1, 1]) sph(0.016, P2.rubber('sparewheel', 0x0c0d10), 6.60 + sx * 0.03, TOP + 0.03, 5.83 - sx * 0.02, { parent: livingG, cast: false });

  /* little blue victory trophy on the wing next to the PS4 — hidden until D4N1GX-48 is beaten (session only) */
  const trophyG = new THREE.Group(); trophyG.position.set(6.82, TOP, 5.84); trophyG.rotation.y = -0.35; trophyG.visible = false; livingG.add(trophyG);
  const trophyM = P2.M('sparetrophy', { color: 0x2f7fff, roughness: 0.22, metalness: 0.85, emissive: 0x0a2a6a, emissiveIntensity: 0.30 });
  const trophyDk = P2.lam('sparetrophybase', 0x14203a, { roughness: 0.35, metalness: 0.5 });
  rbox(0.10, 0.022, 0.10, 0.006, trophyDk, 0, 0.011, 0, { parent: trophyG });
  rbox(0.07, 0.014, 0.07, 0.004, trophyM, 0, 0.029, 0, { parent: trophyG, cast: false });
  cyl(0.012, 0.02, 0.055, trophyM, 0, 0.064, 0, { parent: trophyG, seg: 12 });
  cyl(0.052, 0.022, 0.085, trophyM, 0, 0.134, 0, { parent: trophyG, seg: 16 });
  cyl(0.056, 0.056, 0.008, trophyM, 0, 0.178, 0, { parent: trophyG, seg: 16, cast: false });
  for (const sx of [-1, 1]) mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 14, Math.PI), trophyM, sx * 0.055, 0.14, 0, { parent: trophyG, rz: sx * -Math.PI / 2, cast: false });
  SG.trophyG = trophyG; SG.trophy = false;

  /* keyboard: thin body with a key-grid texture on top, on the desk mat in front of the monitor */
  const kbTex = canvasTex(512, 192, (g, w, h) => {
    g.fillStyle = '#16171b'; g.fillRect(0, 0, w, h);
    const rows = 5, cols = 14, kx = 10, ky = 10, kw = (w - 22) / cols, kh = (h - 22) / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let ww = kw - 3;
      if (r === 4 && c >= 3 && c <= 8) { if (c > 3) continue; ww = kw * 6 - 3; }
      const x = kx + c * kw, y = ky + r * kh;
      g.fillStyle = '#262932'; g.fillRect(x + 1, y + 1, ww, kh - 3);
      g.fillStyle = '#343844'; g.fillRect(x + 1, y + 1, ww, 4);
      g.fillStyle = 'rgba(210,220,240,.28)'; g.fillRect(x + 6, y + kh * 0.35, ww - 12, 3);
    }
  });
  const kbG = new THREE.Group(); kbG.position.set(6.08, TOP, 6.42); kbG.rotation.y = 0.03; livingG.add(kbG);
  rbox(0.42, 0.018, 0.15, 0.008, P2.lam('sparekb', 0x1a1b20, { roughness: 0.42 }), 0, 0.009, 0, { parent: kbG });
  plane(0.405, 0.138, P2.M('sparekbkeys', { map: kbTex, roughness: 0.5, emissive: 0xffffff, emissiveMap: kbTex, emissiveIntensity: 0.07 }), 0, 0.0187, 0, { rx: -Math.PI / 2, parent: kbG, cast: false, recv: false });

  /* mouse (right of the keyboard) + cable looping back toward the monitor */
  rbox(0.07, 0.032, 0.115, 0.03, P2.plastic('sparemouse', 0x1d1f24, { roughness: 0.4 }), 5.72, TOP + 0.016, 6.44, { ry: 0.22, parent: livingG });
  cyl(0.012, 0.012, 0.012, P2.rubber('sparewheel', 0x0c0d10), 5.72, TOP + 0.032, 6.42, { parent: livingG, seg: 10, cast: false });
  tube([[5.72, TOP + 0.012, 6.375], [5.69, TOP + 0.006, 6.305], [5.80, TOP + 0.006, 6.30], [5.95, TOP + 0.008, 6.36], [6.0, TOP + 0.01, 6.56], [6.05, TOP + 0.008, 6.66]], 0.006, P2.rubber('sparecable', 0x101114), { parent: livingG, seg: 28, cast: false });

  /* headset resting between the monitor and the mouse */
  const hsM = P2.plastic('spareheadset', 0x18191d, { roughness: 0.45 });
  const hsG = new THREE.Group(); hsG.position.set(5.84, TOP + 0.022, 6.66); hsG.rotation.set(0.25, 0.5, 0.42); livingG.add(hsG);
  mesh(new THREE.TorusGeometry(0.075, 0.011, 8, 18, Math.PI), hsM, 0, 0.02, 0, { parent: hsG });
  for (const sx of [-1, 1]) rbox(0.055, 0.085, 0.048, 0.02, hsM, sx * 0.075, -0.018, 0, { parent: hsG });
})();

/* ---------- tall standing bookcase on the right (west) wall, far end: white frame, 5 shelf levels, stocked ---------- */
(() => {
  const whiteM = P2.paint('spareshelfwhite', 0xe9e4da, { roughness: 0.55 });
  const backM = P2.paint('spareshelfback', 0xd9d3c6, { roughness: 0.7 });
  const plinthM = P2.paint('spareshelfplinth', 0xd2ccc0, { roughness: 0.6 });
  const X0 = 3.86, X1 = 4.16, XC = 4.01, Z0 = 5.70, Z1 = 6.85, ZC = (Z0 + Z1) / 2;   // 0.30 deep, 1.15 wide, top 1.96
  box(0.012, 1.86, 1.09, backM, X0 + 0.012, 1.02, ZC, { parent: livingG, cast: false });          // back panel
  rbox(0.30, 1.90, 0.03, 0.006, whiteM, XC, 1.0, Z0 + 0.015, { parent: livingG });                 // side panels
  rbox(0.30, 1.90, 0.03, 0.006, whiteM, XC, 1.0, Z1 - 0.015, { parent: livingG });
  rbox(0.30, 0.035, 1.15, 0.006, whiteM, XC, 1.9425, ZC, { parent: livingG });                     // top board
  box(0.27, 0.10, 1.08, plinthM, XC, 0.05, ZC, { parent: livingG, cast: false });                  // base plinth
  const shelfY = [0.10, 0.46, 0.82, 1.18, 1.54];
  for (const y of shelfY) rbox(0.285, 0.03, 1.085, 0.004, whiteM, XC + 0.005, y + 0.015, ZC, { parent: livingG });
  P2.soft(0.42, 1.22, 4.03, ZC, 0.55, 0.0044, livingG);
  // item levels (top surface of each board) and a few shared materials
  const t = [0.115, 0.475, 0.835, 1.195, 1.555];
  const bkC = [0x8a3a2e, 0x2f4a6a, 0xc8a54a, 0x3f6a4a, 0x6a4a7a, 0xd8d2c4, 0xb05a2a, 0x2a5e6a];
  const bkM = bkC.map((c, i) => P2.lam('sparebookspine' + i, c, { roughness: 0.62 }));
  const kraft = P2.paint('sparebox1', 0xb89a6a, { roughness: 0.85 });
  const mugM = P2.plastic('sparemug', 0xe9e3d6, { roughness: 0.4 });
  const brass = P2.metal('hallbrass', 0xb9a57a, { metalness: 0.82 });
  const leafM = P2.plastic('spareleaf', 0x4d8434, { roughness: 0.82 });
  const bookRow = (y, z0, n, hMin, hMax, seed) => {                    // n standing books from z0 toward +z
    for (let i = 0; i < n; i++) {
      const bh = hMin + ((i * 37 + seed * 11) % 100) / 100 * (hMax - hMin);
      rbox(0.14, bh, 0.04, 0.006, bkM[(i + seed) % bkM.length], 4.02, y + bh / 2, z0 + i * 0.047, { parent: livingG, ry: (i % 2 ? 0.035 : -0.03) });
    }
  };
  const flatBooks = (y, z, seed) => {
    rbox(0.16, 0.035, 0.22, 0.006, bkM[seed % bkM.length], 4.01, y + 0.018, z, { parent: livingG, ry: 0.07 });
    rbox(0.15, 0.033, 0.20, 0.006, bkM[(seed + 2) % bkM.length], 4.01, y + 0.052, z, { parent: livingG, ry: -0.05 });
    rbox(0.14, 0.03, 0.19, 0.006, bkM[(seed + 4) % bkM.length], 4.01, y + 0.084, z, { parent: livingG, ry: 0.03 });
  };
  const tin = (y, z, col, key) => {
    cyl(0.05, 0.05, 0.095, P2.plastic(key, col, { roughness: 0.45 }), 4.01, y + 0.048, z, { parent: livingG });
    cyl(0.053, 0.053, 0.016, P2.metal('jarlid', 0xb8a068), 4.01, y + 0.103, z, { parent: livingG, cast: false, seg: 16 });
  };
  const mug = (y, z, key, col) => {
    cyl(0.04, 0.036, 0.08, P2.plastic(key, col, { roughness: 0.42 }), 4.02, y + 0.04, z, { parent: livingG });
    mesh(new THREE.TorusGeometry(0.024, 0.006, 6, 12), P2.plastic(key, col, { roughness: 0.42 }), 4.02, y + 0.042, z + 0.04, { parent: livingG, cast: false });
  };
  const plant = (y, z, s) => {
    cyl(0.05 * s, 0.038 * s, 0.085 * s, P2.plastic('sparepot', 0x9a5a3a, { roughness: 0.8 }), 4.0, y + 0.043 * s, z, { parent: livingG });
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      sph(0.034 * s, leafM, 4.0 + Math.cos(a) * 0.026 * s, y + (0.12 + (i % 2) * 0.02) * s, z + Math.sin(a) * 0.026 * s, { parent: livingG, sc: [0.55, 1.9, 0.4], rz: Math.cos(a) * 0.7, cast: false });
    }
  };
  const figurine = (y, z, bodyCol, key, ry) => {
    const g = new THREE.Group(); g.position.set(4.01, y, z); g.rotation.y = ry; livingG.add(g);
    const bm = P2.plastic(key, bodyCol, { roughness: 0.5 });
    rbox(0.085, 0.095, 0.065, 0.02, bm, 0, 0.05, 0, { parent: g });
    sph(0.045, P2.plastic('sparefigskin', 0xe8d2b8, { roughness: 0.6 }), 0, 0.132, 0, { parent: g, ws: 12, hs: 10 });
    for (const sx of [-1, 1]) rbox(0.03, 0.05, 0.035, 0.012, bm, sx * 0.03, 0.022, 0.012, { parent: g, cast: false });
    for (const sx of [-1, 1]) rbox(0.026, 0.07, 0.035, 0.012, bm, sx * 0.058, 0.06, 0, { parent: g, cast: false });
  };
  /* --- level 1 (floor level, y 0.115) --- */
  bookRow(t[0], 5.78, 5, 0.19, 0.24, 0);
  rbox(0.20, 0.22, 0.26, 0.012, kraft, 4.01, t[0] + 0.11, 6.15, { parent: livingG });
  rbox(0.19, 0.012, 0.25, 0.004, P2.paint('sparebox1lid', 0xa88c5e, { roughness: 0.85 }), 4.01, t[0] + 0.225, 6.15, { parent: livingG, cast: false });
  flatBooks(t[0], 6.42, 1);
  rbox(0.20, 0.18, 0.22, 0.012, P2.paint('sparebox2', 0x4a6a8a, { roughness: 0.8 }), 4.01, t[0] + 0.09, 6.70, { parent: livingG });
  /* --- level 2 (y 0.475) --- */
  sph(0.062, P2.plastic('spareball', 0xd9622a, { roughness: 0.55 }), 4.01, t[1] + 0.062, 5.84, { parent: livingG });
  flatBooks(t[1], 6.05, 2);
  tin(t[1], 6.27, 0x3b6ea8, 'sparetin');
  mug(t[1], 6.42, 'sparemug2', 0x2f5d7a);
  figurine(t[1], 6.60, 0x4a8a5c, 'sparetoy2', 0.4);
  bookRow(t[1], 6.72, 2, 0.15, 0.19, 3);
  /* --- level 3 (y 0.835) --- */
  plant(t[2], 5.88, 1);
  rbox(0.18, 0.16, 0.20, 0.012, kraft, 4.01, t[2] + 0.08, 6.10, { parent: livingG });
  rbox(0.085, 0.025, 0.085, 0.006, P2.paint('sparetrophybase', 0x2a2320, { roughness: 0.5 }), 4.01, t[2] + 0.0125, 6.30, { parent: livingG });
  cyl(0.013, 0.02, 0.07, brass, 4.01, t[2] + 0.06, 6.30, { parent: livingG, seg: 12 });
  cyl(0.05, 0.022, 0.085, brass, 4.01, t[2] + 0.137, 6.30, { parent: livingG });
  tin(t[2], 6.46, 0x8a3a2e, 'sparetin2');
  flatBooks(t[2], 6.67, 4);
  /* --- level 4 (y 1.195) --- */
  bookRow(t[3], 5.77, 4, 0.2, 0.25, 5);
  rbox(0.09, 0.09, 0.09, 0.015, P2.plastic('sparetoy3', 0xd9c48a, { roughness: 0.55 }), 4.01, t[3] + 0.045, 6.07, { ry: 0.5, parent: livingG });
  mug(t[3], 6.22, 'sparemug', 0xe9e3d6);
  figurine(t[3], 6.40, 0xd9622a, 'sparefig2', -0.5);
  rbox(0.16, 0.13, 0.18, 0.012, P2.paint('sparebox3', 0x6a8a6a, { roughness: 0.8 }), 4.01, t[3] + 0.065, 6.60, { parent: livingG });
  rbox(0.11, 0.08, 0.11, 0.01, kraft, 4.01, t[3] + 0.17, 6.60, { parent: livingG, ry: 0.3 });
  /* --- level 5 (top, y 1.555) --- */
  rbox(0.22, 0.20, 0.34, 0.015, P2.paint('sparebox4', 0xe2dccf, { roughness: 0.8 }), 4.01, t[4] + 0.10, 5.98, { parent: livingG });
  rbox(0.225, 0.02, 0.345, 0.01, P2.paint('sparebox4lid', 0xd2cabb, { roughness: 0.8 }), 4.01, t[4] + 0.205, 5.98, { parent: livingG, cast: false });
  bookRow(t[4], 6.22, 4, 0.21, 0.26, 6);
  plant(t[4], 6.48, 0.9);
  tin(t[4], 6.63, 0x4a8a5c, 'sparetin3');
  sph(0.045, P2.plastic('sparetoy', 0xd97a2a, { roughness: 0.55 }), 4.01, t[4] + 0.047, 6.77, { parent: livingG });
})();

/* ---------- bed along the right (west) wall near the door: base, mattress, duvet, two pillows ---------- */
(() => {
  const frameM = P2.wood('sparebedframe', 0x5a4030, { bumpScale: 0.004, aoMapIntensity: 0.5 });
  const plinthM = P2.rubber('toekick');
  const mattressM = P2.fabric('sparemattress', 0xd8d3c9);
  const duvetM = P2.fabric('spareduvet', 0x7a8794, { side: THREE.DoubleSide, bumpScale: 0.007 });
  const throwM = P2.fabric('sparethrowthrow', 0xb07e56, { bumpScale: 0.006 });
  const pilA = P2.fabric('sparepillowA', 0xe9e3d5);
  const pilB = P2.fabric('sparepillowB', 0xd9cdb8);
  const BX = 4.335, BZ0 = 3.86, BZ1 = 5.66, BLEN = BZ1 - BZ0, BZC = (BZ0 + BZ1) / 2;
  box(0.86, 0.07, 1.66, plinthM, BX, 0.035, BZC, { parent: livingG, cast: false });
  rbox(0.97, 0.26, BLEN, 0.02, frameM, BX, 0.17, BZC, { parent: livingG });
  P2.soft(1.24, 2.04, BX - 0.02, BZC, 0.58, 0.0044, livingG);
  // headboard against the north wall
  rbox(0.97, 0.62, 0.06, 0.02, frameM, BX, 0.41, 3.845, { parent: livingG });
  rbox(0.86, 0.42, 0.02, 0.01, P2.fabric('spareheadboard', 0x4a4f58), BX, 0.44, 3.879, { parent: livingG, cast: false });
  // mattress
  rbox(0.93, 0.17, 1.74, 0.04, mattressM, BX, 0.385, BZC, { parent: livingG });
  // duvet over the lower part + turned-back top edge + drape over the room-facing side
  rbox(0.97, 0.085, 1.42, 0.04, duvetM, BX, 0.50, 4.91, { parent: livingG });
  rbox(0.95, 0.075, 0.13, 0.035, duvetM, BX, 0.53, 4.25, { parent: livingG, cast: false });
  rbox(0.03, 0.2, 1.42, 0.012, duvetM, 4.835, 0.39, 4.91, { parent: livingG, cast: false });
  // folded throw blanket at the foot
  rbox(0.98, 0.05, 0.34, 0.024, throwM, BX, 0.565, 5.44, { parent: livingG });
  // two pillows at the head (north end)
  rbox(0.40, 0.115, 0.31, 0.05, pilA, 4.11, 0.53, 4.03, { parent: livingG, ry: 0.05 });
  rbox(0.40, 0.115, 0.31, 0.05, pilB, 4.57, 0.53, 4.03, { parent: livingG, ry: -0.04 });
})();

/* ---------- open box with random stuff on the floor, waste bin, rug ---------- */
(() => {
  const G = new THREE.Group(); G.position.set(5.15, 0, 5.70); G.rotation.y = 0.24; livingG.add(G);
  const card = P2.paint('sparecardboard', 0xb08757, { roughness: 0.9 });
  const cardIn = P2.paint('sparecardboardin', 0x9a7549, { roughness: 0.92 });
  const W = 0.40, D = 0.40, BH = 0.28, T = 0.014;
  box(W, T, D, card, 0, T / 2, 0, { parent: G, cast: false });
  box(W, BH, T, card, 0, BH / 2, D / 2 - T / 2, { parent: G }); box(W, BH, T, card, 0, BH / 2, -D / 2 + T / 2, { parent: G });
  box(T, BH, D, card, W / 2 - T / 2, BH / 2, 0, { parent: G }); box(T, BH, D, card, -W / 2 + T / 2, BH / 2, 0, { parent: G });
  box(W - 2 * T, 0.02, D - 2 * T, cardIn, 0, 0.02, 0, { parent: G, cast: false });
  // four open flaps folded outward and drooping from the rim
  mesh(new THREE.BoxGeometry(0.40, 0.012, 0.17), card, 0, 0.218, D / 2 + 0.056, { rx: 0.85, parent: G, cast: false });
  mesh(new THREE.BoxGeometry(0.40, 0.012, 0.17), card, 0, 0.218, -D / 2 - 0.056, { rx: -0.85, parent: G, cast: false });
  mesh(new THREE.BoxGeometry(0.17, 0.012, 0.40), card, W / 2 + 0.056, 0.218, 0, { rz: -0.85, parent: G, cast: false });
  mesh(new THREE.BoxGeometry(0.17, 0.012, 0.40), card, -W / 2 - 0.056, 0.218, 0, { rz: 0.85, parent: G, cast: false });
  // assorted clutter inside: ball, books, bottle, toy cube, cloth, controller
  sph(0.068, P2.plastic('spareball', 0xd9622a, { roughness: 0.55 }), -0.06, 0.30, 0.02, { parent: G });
  rbox(0.17, 0.035, 0.22, 0.008, P2.lam('sparebook1', 0x2f4a6a, { roughness: 0.6 }), 0.07, 0.2, -0.05, { rx: 0.3, rz: -0.35, ry: 0.2, parent: G });
  rbox(0.15, 0.03, 0.2, 0.008, P2.lam('sparebook2', 0x8a3a2e, { roughness: 0.6 }), 0.01, 0.24, 0.07, { rx: -0.25, rz: 0.5, ry: -0.3, parent: G });
  cyl(0.03, 0.033, 0.17, P2.plastic('sparebottle', 0x2f6ea8, { roughness: 0.35 }), 0.115, 0.2, 0.105, { parent: G });
  cyl(0.018, 0.018, 0.03, P2.plastic('sparebottlecap', 0xd8d2c4, { roughness: 0.5 }), 0.115, 0.30, 0.105, { parent: G, seg: 12 });
  rbox(0.09, 0.09, 0.09, 0.015, P2.plastic('sparetoy2', 0x4a8a5c, { roughness: 0.55 }), -0.125, 0.31, 0.115, { ry: 0.5, rz: 0.2, parent: G });
  rbox(0.15, 0.05, 0.11, 0.022, P2.fabric('sparecloth', 0xd9cdb8), -0.01, 0.285, -0.125, { ry: 0.4, parent: G });
  rbox(0.11, 0.028, 0.07, 0.018, P2.lam('sparectrl', 0x17181c, { roughness: 0.4 }), -0.1, 0.3, -0.09, { ry: 0.7, rz: -0.2, parent: G });

  // small waste bin by the desk + flat woven rug in the middle of the floor
  cyl(0.075, 0.06, 0.22, P2.plastic('sparebin', 0x3a3d44, { roughness: 0.6 }), 5.25, 0.11, 6.58, { parent: livingG });
  cyl(0.068, 0.068, 0.012, P2.rubber('sparebinin', 0x15161a), 5.25, 0.216, 6.58, { parent: livingG, cast: false, seg: 16 });
  P2.soft(0.26, 0.26, 5.25, 6.58, 0.5, 0.004, livingG);
  plane(1.0, 0.8, P2.M('sparerug', { map: P2.rep(P2.T.rug, 2.0, 1.6), color: 0x9a8c7c, roughness: 0.96, metalness: 0, bumpMap: P2.weaveB, bumpScale: 0.005 }), 5.42, 0.0035, 5.05, { rx: -Math.PI / 2, rz: 0.08, parent: livingG, cast: false });
})();

/* ---------- spare game room colliders (design units -> world via addColS) ---------- */
addColS(5.45, 6.28, 6.95, 6.90, 0.76);   // L-desk main run along the far wall
addColS(6.33, 5.70, 6.95, 6.28, 0.76);   // L-desk return wing along the left wall
addColS(3.85, 3.80, 4.86, 5.68, 0.50);   // bed (walkable top)
addColS(3.85, 3.80, 4.86, 3.90, 2.40);   // headboard
addColS(3.85, 5.70, 4.18, 6.86, 1.96);   // tall standing bookcase
addColS(4.91, 5.46, 5.39, 5.94, 0.42);   // open box with random stuff
addColS(5.17, 6.51, 5.33, 6.65, 0.24);   // waste bin

/* ---------- PS4 power + monitor screen + monitor-punch trigger (D4N1GX-48, part_23) ---------- */
function sgRedrawScreen(prog) {
  const g = SG.screenCtx; if (!g || !SG.screenDraw) return;
  SG.screenDraw(g, SG.screenW, SG.screenH);
  if (prog > 0) {
    const W = SG.screenW, H = SG.screenH, cx = W * 0.46, cy = H * 0.42;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const rg = g.createRadialGradient(cx, cy, 4, cx, cy, W * 0.66 * Math.min(1, prog + 0.25));
    rg.addColorStop(0, 'rgba(225,246,255,' + (0.85 * Math.min(1, prog + 0.15)).toFixed(3) + ')');
    rg.addColorStop(0.35, 'rgba(111,203,255,' + (0.4 * prog).toFixed(3) + ')');
    rg.addColorStop(1, 'rgba(111,203,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    g.lineCap = 'round'; g.shadowColor = '#6fcbff'; g.shadowBlur = 14;
    for (let i = 0; i < SG.cracks.length; i++) {
      const c = SG.cracks[i], n = Math.max(0, Math.min(1, (prog - c.d) / c.len));
      if (n <= 0) continue;
      const pts = c.pts, m = Math.max(2, Math.floor(pts.length * n));
      g.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(160,230,255,0.92)';
      g.lineWidth = c.w;
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (let j = 1; j < m; j++) g.lineTo(pts[j][0], pts[j][1]);
      g.stroke();
    }
    g.restore();
  }
  SG.screenTex.needsUpdate = true;
}
function sgPowerPS4(on, silent) {
  on = !!on; const was = SG.ps4On; SG.ps4On = on;
  if (SG.ledMat) { if (on) SG.ledMat.color.setRGB(0.26, 0.55, 1.5); else SG.ledMat.color.setRGB(0.05, 0.10, 0.30); }
  if (SG.screenM) {
    if (on) { SG.screenM.color.setRGB(1, 1, 1); SG.screenM.emissiveIntensity = 0.62; }
    else { SG.screenM.color.setRGB(0.06, 0.07, 0.10); SG.screenM.emissiveIntensity = 0.02; }
  }
  if (SG.monL) SG.monL.intensity = on ? 0.38 : 0.13;
  if (SG.ps4Light && !on) SG.ps4Light.intensity = 0;
  if (on && !was) {
    SG.bootT = 0;
    if (!silent) {
      try { const A = window.__d4Audio; if (A && A.playSfx) A.playSfx('ps4'); } catch (e) { }
      if (typeof showToast === 'function') showToast('PLAYSTATION ON — THE MONITOR IS HUMMING…', false);
    }
  }
  if (!on) { SG.bootT = -1; sgRedrawScreen(0); }
  else if (!silent) sgRedrawScreen(0);
  return SG.ps4On;
}
function sgNearPS4() {
  if (seated || SG.busy) return false;
  if (typeof propCarrying === 'function' && propCarrying()) return false;
  const pw = SG.ps4World;
  if (Math.hypot(player.x - pw.x, player.z - pw.z) > 1.55) return false;
  return lookingAt(pw.x, pw.y, pw.z, 0.72);
}
function sgNearMonitor() {
  if (seated || SG.busy) return false;
  if (typeof propCarrying === 'function' && propCarrying()) return false;
  const mw = SG.monitorWorld;
  if (Math.hypot(player.x - mw.x, player.z - mw.z) > 1.75) return false;
  return lookingAt(mw.x, mw.y, mw.z, 0.55);
}
function spareGamePrompt() {
  if (typeof window !== 'undefined' && window.__antivirusMode && window.__antivirusMode()) return '';
  if (SG.busy) return '';
  if (sgNearPS4()) return IS_MOBILE ? (SG.ps4On ? 'TAP USE — PS4 OFF' : 'TAP USE — PS4 ON') : (SG.ps4On ? 'E — turn off the PlayStation' : 'E — turn on the PlayStation');
  if (SG.ps4On && sgNearMonitor()) return IS_MOBILE ? 'PUNCH THE MONITOR' : 'PUNCH the monitor';
  return '';
}
function interactSpareGame() {
  if (typeof window !== 'undefined' && window.__antivirusMode && window.__antivirusMode()) return false;
  if (!sgNearPS4()) return false;
  sgPowerPS4(!SG.ps4On, false);
  return true;
}
function sgMonitorStrike(def) {
  if (typeof window !== 'undefined' && window.__antivirusMode && window.__antivirusMode()) return false;
  if (!SG.ps4On || SG.busy || seated) return false;
  if (!def || def.key === 'gun') return false;
  if (typeof window !== 'undefined' && window.__d4Stage && window.__d4Stage.active) return false;
  const mw = SG.monitorWorld;
  const dx = mw.x - player.x, dz = mw.z - player.z, d = Math.hypot(dx, dz) || 1e-3;
  if (d > (def.range || 0.86) + 0.95) return false;
  if (player.z > mw.z + 0.35) return false;                       // must be on the room side of the screen
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const dot = (dx * fx + dz * fz) / d;
  if (dot < 0.25 && d > 0.95) return false;
  if (Math.abs(mw.y - (player.y + 1.62)) > 1.4) return false;
  return true;
}
/* wrap doHit (part_06): a melee hit landing on the powered monitor starts the D4N1GX-48 suck cutscene (part_23) */
const _sgOrigDoHit = (typeof doHit === 'function') ? doHit : null;
if (_sgOrigDoHit) {
  doHit = function (def) {
    const r = _sgOrigDoHit(def);
    try {
      if (sgMonitorStrike(def)) {
        SG.punches++;
        SG.roomSpot = { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch };
        SG.busy = true;
        const st = typeof window !== 'undefined' ? window.__d4Stage : null;
        if (st && typeof st.beginSuck === 'function') st.beginSuck(1); else SG.busy = false;
      }
    } catch (e) { }
    return r;
  };
}
/* per-frame LED / boot blink + warm monitor glow (no light .visible toggling — intensity only).
   Pushed from part_23's frame hook (frameHooks itself is declared in part_03, after this file). */
function sgFrame(dt) {
  if (!SG.ps4On) { if (SG.ps4Light && SG.ps4Light.intensity !== 0) SG.ps4Light.intensity = 0; return; }
  if (SG.bootT >= 0 && SG.bootT < 1.6) {
    SG.bootT += dt; const t = SG.bootT;
    const k = t < 1.2 ? Math.max(0, 0.5 + 0.5 * Math.sin(t * 24)) * Math.min(1, t / 0.06) : 1;
    if (SG.ledMat) SG.ledMat.color.setRGB(0.22 * k + 0.04, 0.46 * k + 0.08, 1.5 * k + 0.1);
    if (SG.ps4Light) SG.ps4Light.intensity = 0.40 * k;
    if (SG.monL && !SG.busy) SG.monL.intensity = 0.38 + 0.14 * Math.sin(t * 31);
    if (SG.screenM && !SG.busy) SG.screenM.emissiveIntensity = 0.62 + 0.16 * Math.sin(t * 44) * (1 - t / 1.6);
    if (t >= 1.6) {
      SG.bootT = -1;
      if (SG.ledMat) SG.ledMat.color.setRGB(0.26, 0.55, 1.5);
      if (SG.ps4Light) SG.ps4Light.intensity = 0.36;
      if (SG.monL && !SG.busy) SG.monL.intensity = 0.38;
      if (SG.screenM && !SG.busy) SG.screenM.emissiveIntensity = 0.62;
    }
  } else if (!SG.busy) {
    if (SG.ps4Light) SG.ps4Light.intensity = 0.36 + 0.04 * Math.sin(totalT * 2.4);
    if (SG.monL) SG.monL.intensity = 0.38 + 0.02 * Math.sin(totalT * 7.1);
  }
}
window.__spareGame = {
  SG, powerPS4: sgPowerPS4, redrawScreen: sgRedrawScreen, nearPS4: sgNearPS4, nearMonitor: sgNearMonitor, frameTick: sgFrame,
  get ps4On() { return SG.ps4On; }, get screenM() { return SG.screenM; }, get monL() { return SG.monL; },
  monitorWorld: SG.monitorWorld, ps4World: SG.ps4World,
  setBusy: (v) => { SG.busy = !!v; },
  onReturn: () => { SG.bootT = -1; if (SG.ledMat) SG.ledMat.color.setRGB(0.26, 0.55, 1.5); if (SG.ps4Light) SG.ps4Light.intensity = 0.36; },
  awardTrophy: () => { SG.trophy = true; if (SG.trophyG) SG.trophyG.visible = true; return true; },
  get trophy() { return SG.trophy; },
  state: () => ({ ps4On: SG.ps4On, busy: SG.busy, bootT: +SG.bootT.toFixed(2), punches: SG.punches, prompt: spareGamePrompt(), led: SG.ledMat ? SG.ledMat.color.toArray().map(v => +v.toFixed(2)) : null, emissive: SG.screenM ? +SG.screenM.emissiveIntensity.toFixed(2) : null, trophy: SG.trophy })
};

window.__spare = {
  SPARE, SPARE_WAY, SPARE_DOOR, nearSpareDoor, spareDoorPrompt, interactSpareDoor,
  state: () => ({ open: SPARE_DOOR.open, k: +SPARE_DOOR.k.toFixed(3), closed: SPARE_DOOR.collider ? !SPARE_DOOR.collider.off : null, prompt: spareDoorPrompt() })
};
