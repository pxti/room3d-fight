/* ================= DYNAMIC PROPS: FIXED-STEP PHYSICS · GRAB/CARRY/THROW · TOPPLE · THROWN HITS · MP SYNC =================
   Loose props (bottles, cans, cups, breakable plates, dumbbell) live in SCALED world coordinates and run through a
   clamped fixed-timestep accumulator (FIXED_DT = 1/120, FIXED_MAX_STEPS = 8, same pattern as part_03's movement
   loop) so physics is frame-rate independent. Each prop has velocity, yaw spin, tilt spring + topple state,
   ground/surface contact via supportAt, friction/restitution, sleeping, prop-prop and prop-wall (slider)
   collisions, player/remote-avatar push knockback. The pedestal fan FAN is toppleable by running into it,
   carrying a prop into it, throwing props at it, and combat strikes. Grab/carry/throw: E / G / click on desktop,
   window.__props.tryUse() for the mobile USE button. MP protocol stays compatible: {t:'prop'|'propGrab'|
   'propThrow'|'propTopple'} (prop rows append yaw/toppled/ay; propThrow carries spin/tilt state). */
(function initDynamicProps() {
  const K = WORLD_SCALE;
  const HALF_PI = Math.PI / 2;
  const GRAB_REACH = 0.8;        // max horizontal distance from the player to the prop's surface (m, scaled world)
  const GRAB_DOT = 0.82;         // min camera-forward dot to the prop centre (tight aim cone, must actually look at it)
  const GRAB_UP = 0.6;           // prop centre may be at most this far above chest height (blocks high-shelf grabs)
  const GRAB_DOWN = 1.05;        // prop centre may be at most this far below chest height (floor props while standing)
  const GRAV_P = 14.5;
  const PROPS = [];
  const CARRY = { id: -1, dropCd: 0 };
  const TMP = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0 };
  const REMOTE_TGT = new Map();       // prop id -> [x,y,z,rx,rz,yaw,toppled,ay] rows from peers
  let lastGrabPrompt = '';
  let propAcc = 0, lastPropSteps = 0, syncT = 0, prevRoundSt = '', prevSeq = -1;

  /* ---------- per-kind physical profile (mesh heights in local/unscaled room units) ---------- */
  const KIND = {
    bottle: { h: 0.26, rad: 0.036, lift: 0.036, rest: 0.26, mu: 3.4, rollMu: 0.55, round: true, canTopple: true, mass: 0.85 },
    can: { h: 0.13, rad: 0.036, lift: 0.036, rest: 0.30, mu: 3.0, rollMu: 0.50, round: true, canTopple: true, mass: 0.55 },
    cup: { h: 0.11, rad: 0.048, lift: 0.044, rest: 0.16, mu: 3.6, rollMu: 0.75, round: true, canTopple: true, mass: 0.5 },
    plate: { h: 0.028, rad: 0.105, lift: 0.0, rest: 0.12, mu: 4.5, rollMu: 4.5, round: false, canTopple: false, mass: 0.6 },
    dumbbell: { h: 0.17, rad: 0.06, lift: 0.06, rest: 0.03, mu: 5.5, rollMu: 5.5, round: false, canTopple: true, mass: 3.2 }
  };

  function addProp(id, kind, lx, ly, lz, opts = {}) {
    const g = new THREE.Group();
    g.scale.setScalar(K);
    g.rotation.order = 'YXZ';   // yaw first, then topple tilt about the prop's own horizontal axis (keeps a toppled dumbbell flat for any yaw)
    const cfg = KIND[kind] || KIND.bottle;
    const r = (opts.rad || 0.085) * (opts.big ? 1.25 : 1);
    if (kind === 'bottle') {
      const bm = mat({ color: 0xdfe9ee, roughness: 0.15, transparent: true, opacity: 0.66 });
      cyl(0.036, 0.038, 0.18, bm, 0, 0.09, 0, { parent: g });
      cyl(0.017, 0.032, 0.04, bm, 0, 0.2, 0, { parent: g });
      cyl(0.018, 0.018, 0.03, mat({ color: 0xd5281e, roughness: 0.45 }), 0, 0.235, 0, { parent: g });
    } else if (kind === 'can') {
      cyl(0.036, 0.036, 0.12, mat({ color: opts.color || 0xc0392b, roughness: 0.35, metalness: 0.5 }), 0, 0.06, 0, { parent: g });
      cyl(0.031, 0.031, 0.008, mat({ color: 0xc9ccd2, roughness: 0.25, metalness: 0.85 }), 0, 0.124, 0, { parent: g });
    } else if (kind === 'cup') {
      cyl(0.048, 0.034, 0.11, mat({ color: opts.color || 0xf2efe8, roughness: 0.5 }), 0, 0.055, 0, { parent: g });
    } else if (kind === 'plate') {
      // y = half the cylinder height so the mesh base sits exactly at the group origin (touches the surface)
      cyl(0.115, 0.1, 0.014, mat({ color: 0xf2efe8, roughness: 0.7 }), 0, 0.007, 0, { parent: g });
    } else if (kind === 'dumbbell') {
      // plate radius 0.06 -> centre at y 0.06 so the lowest point of the weights sits at the group origin (base)
      cyl(0.016, 0.016, 0.3, mat({ color: 0xcfd4de, roughness: 0.2, metalness: 0.94 }), 0, 0.06, 0, { rz: Math.PI / 2, parent: g });
      for (const sx of [-0.14, 0.14]) cyl(0.06, 0.06, 0.05, mat({ color: 0x17181c, roughness: 0.6 }), sx, 0.06, 0, { rz: Math.PI / 2, parent: g });
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    scene.add(g);
    const p = {
      id, kind, g, cfg, big: !!opts.big, rad: r, rad2: r,
      x: lx * K, y: ly * K, z: lz * K, vx: 0, vy: 0, vz: 0,
      yaw: 0, ay: 0, rx: 0, rz: 0, rvx: 0, rvz: 0,
      toppled: false, tdx: 0, tdz: 1, tx: 0, tz: 0,
      held: false, heldBy: '', owner: '', thrower: '', rest: true, needFinal: false, hitCd: 0, age: 0,
      broken: false, thrown: false,
      onGround: true, ix: lx * K, iy: ly * K, iz: lz * K,
      // authored placement anchor (scaled world) + intent: ly > 0.05 means "belongs on a table/counter top",
      // everything else is a floor prop. hx/hz are the validated home spot (may be relocated from the anchor).
      ax: lx * K, az: lz * K, prefY: ly * K, elev: ly > 0.05, hx: lx * K, hz: lz * K,
      h: cfg.h * K, hy: cfg.h * K * 0.5, lift: cfg.lift * K, mass: cfg.mass * (opts.big ? 1.35 : 1), floor: !!opts.floor
    };
    g.position.set(p.x, p.y, p.z);
    // PROPS is indexed by id everywhere (grab/carry/net/state), so keep addProp calls in ascending id order
    if (id !== PROPS.length) console.warn('[props] addProp id out of order', id, PROPS.length);
    PROPS.push(p);
    return p;
  }

  /* ---------- prop layout (unscaled local room coords; y = authored surface height above the floor) ----------
     Positions are anchors only: every prop is grounded at boot by supportAt() (see "support-surface placement"
     below), so if furniture moves the props follow the real collider tops or relocate to a valid surface.
     Living/kitchen props sit on the current dining table (TX 0.75 / TZ 4.55, collider x 0.02..1.48 z 3.70..5.40),
     the kitchen far-wall counter and the sink-run counter (both top 0.93) — clear of the static table clutter/appliances. */
  // bedroom (ids stay compact 0..13 after removing the old cream box props; network lookups bounds-check ids)
  addProp(0, 'bottle', -0.42, 0.0, -1.03, { rad: 0.075 });
  addProp(1, 'bottle', 0.15, 0.0, 0.10, { rad: 0.075 });
  addProp(2, 'can', 0.52, 0.0, 0.72, { rad: 0.07 });
  addProp(3, 'cup', -1.08, 0.0, 0.24, { rad: 0.07 });
  addProp(4, 'plate', 0.78, 0.0, 0.76, { rad: 0.1, big: true });
  addProp(5, 'dumbbell', 0.02, 0.0, -0.82, { rad: 0.12, big: true });
  addProp(6, 'can', -0.55, 0.0, -0.52, { color: 0x2a6fb0, rad: 0.07 });
  // living / dining (on the dining table top, clear of the static plates/bowls/laptop clutter)
  addProp(7, 'cup', 0.46, 0.78, 3.92, { rad: 0.07, color: 0x35406b });
  addProp(8, 'can', 0.80, 0.78, 3.93, { rad: 0.07, color: 0xd9a441 });
  // kitchen: sink-run counter south of the basin
  addProp(9, 'plate', -2.70, 0.93, 5.72, { rad: 0.1, big: true });
  // kitchen: far-wall counter (between toaster/oven/kettle)
  addProp(10, 'bottle', -1.57, 0.93, 6.84, { rad: 0.075 });
  addProp(11, 'can', -0.86, 0.93, 6.78, { rad: 0.07, color: 0x2f8f4a });
  // living / dining: second cup on the dining table top (south end)
  addProp(12, 'cup', 0.50, 0.78, 5.18, { rad: 0.07, color: 0xe0c040 });
  // hall doormat area
  addProp(13, 'can', 5.0, 0.0, 3.1, { rad: 0.07, color: 0xc0504d });

  /* ---------- support-surface placement: snap every prop onto the real surface under it ----------
     Colliders from part_02/02b/02c already exist here. Each prop keeps an authored anchor (ax, az) and an
     intent (elev = belongs on furniture). Validation: the anchor must sit on the expected surface (supportAt
     within 0.25 m of the authored height for elevated props, floor for floor props), not inside any taller
     collider, inside the room, and clear of other props. If the furniture moved away or something now covers
     the spot, the prop is relocated: elevated props to the best clear point on a matching-height collider top
     (near its centre), floor props to the nearest free floor spot around the anchor. y is then snapped to
     supportAt(x, z) + REST_EPS so the mesh base touches the surface. Runs once at boot and again on resetAll(). */
  const REST_EPS = 0.002;      // lift above the support top: mesh bases are modelled at the group origin, so 2 mm avoids z-fighting
  const HEIGHT_DRIFT = 0.25;   // a surface whose top is further than this from the authored height does not count as the old support
  const placementLog = [];     // debug: props that were relocated from their authored anchor

  function supportColliderAt(x, z, sup) {
    let best = null;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.off || c.top > 1.2) continue;
      if (x > c.x1 - 0.03 && x < c.x2 + 0.03 && z > c.z1 - 0.03 && z < c.z2 + 0.03 && Math.abs(c.top - sup) < 0.02) {
        if (!best || c.top > best.top) best = c;
      }
    }
    return best;
  }
  function solidAt(x, z, y, skipCol) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.off || c === skipCol || c.top <= y + 0.12) continue;
      if (x > c.x1 && x < c.x2 && z > c.z1 && z < c.z2) return true;
    }
    return false;
  }
  function propOverlapAt(p, x, z, sup) {
    for (let i = 0; i < PROPS.length; i++) {
      const q = PROPS[i];
      if (q === p || q.held || q.heldBy) continue;
      const qs = supportAt(q.hx, q.hz);
      if (Math.abs(qs - sup) > 0.35) continue;          // different shelf/floor -> no clash
      const dx = q.hx - x, dz = q.hz - z;
      const minD = p.rad2 + q.rad2 + 0.02;
      if (dx * dx + dz * dz < minD * minD) return true;
    }
    return false;
  }
  function propSpotValid(p, x, z, elev) {
    const m = Math.max(0.05, p.rad2 * 0.55 + 0.03);
    if (typeof inWorld === 'function' && !inWorld(x, z, m)) return -1;
    const sup = supportAt(x, z);
    if (elev) {
      if (sup < 0.3 || Math.abs(sup - p.prefY) > HEIGHT_DRIFT) return -1;
    } else if (sup > 0.06) return -1;                  // floor prop pushed up onto furniture -> wrong spot
    const col = supportColliderAt(x, z, sup);
    if (solidAt(x, z, sup, col)) return -1;            // covered by taller furniture / a wall
    if (propOverlapAt(p, x, z, sup)) return -1;
    if (col) {                                         // keep the footprint on the support top, not hanging over the edge
      const margin = Math.min(p.rad2 * 0.8 + 0.02, (col.x2 - col.x1) * 0.5, (col.z2 - col.z1) * 0.5);
      if (x < col.x1 + margin || x > col.x2 - margin || z < col.z1 + margin || z > col.z2 - margin) return -1;
    }
    return sup;
  }
  function relocateProp(p, cx, cz) {
    // 1) elevated props: scan clear points on every walkable collider top of a compatible height
    if (p.elev) {
      let best = null, bestScore = 1e9;
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.off || c.top < 0.3 || c.top > 1.2) continue;
        if (Math.abs(c.top - p.prefY) > HEIGHT_DRIFT) continue;
        const w = c.x2 - c.x1, d = c.z2 - c.z1;
        const inset = Math.min(Math.max(0.045, p.rad2 * 0.8 + 0.02), w * 0.45, d * 0.45);
        const x1 = c.x1 + inset, x2 = c.x2 - inset, z1 = c.z1 + inset, z2 = c.z2 - inset;
        if (x2 < x1 || z2 < z1) continue;
        const nx = Math.max(1, Math.min(10, Math.round((x2 - x1) / 0.08) + 1));
        const nz = Math.max(1, Math.min(10, Math.round((z2 - z1) / 0.08) + 1));
        const mx = (c.x1 + c.x2) * 0.5, mz = (c.z1 + c.z2) * 0.5;
        for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) {
          const x = nx === 1 ? mx : x1 + (x2 - x1) * ix / (nx - 1);
          const z = nz === 1 ? mz : z1 + (z2 - z1) * iz / (nz - 1);
          const sup = propSpotValid(p, x, z, true);
          if (sup < 0) continue;
          // prefer the authored height, then points near the anchor, then the collider centre (real furniture top)
          const score = Math.abs(sup - p.prefY) * 8 + Math.hypot(x - cx, z - cz) * 0.35 + Math.hypot(x - mx, z - mz) * 0.65;
          if (score < bestScore) { bestScore = score; best = { x: x, z: z, sup: sup }; }
        }
      }
      if (best) return best;
    }
    // 2) floor (or fallback for elevated props with no matching surface): nearest free floor spot around the anchor
    for (let ring = 0; ring <= 14; ring++) {
      const rad = ring * 0.14;
      const cnt = ring === 0 ? 1 : Math.max(10, Math.round(rad * 22));
      let best = null, bestD = 1e9;
      for (let k = 0; k < cnt; k++) {
        const a = k / cnt * Math.PI * 2;
        const x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad;
        const m = Math.max(0.05, p.rad2 * 0.55 + 0.03);
        if (typeof inWorld === 'function' && !inWorld(x, z, m)) continue;
        if (supportAt(x, z) > 0.06) continue;
        if (solidAt(x, z, 0, null)) continue;
        if (propOverlapAt(p, x, z, 0)) continue;
        const dd = Math.hypot(x - cx, z - cz);
        if (dd < bestD) { bestD = dd; best = { x: x, z: z, sup: 0 }; }
      }
      if (best) return best;
    }
    return null;
  }
  function groundProp(p) {
    let sup = propSpotValid(p, p.hx, p.hz, p.elev);
    if (sup < 0) {
      const spot = relocateProp(p, p.ax, p.az);
      if (spot) {
        const from = [p.hx, p.hz];
        p.hx = spot.x; p.hz = spot.z; sup = spot.sup;
        placementLog.push({ id: p.id, kind: p.kind, from: from, to: [spot.x, spot.z], surface: +spot.sup.toFixed(3) });
      }
    }
    if (sup < 0) sup = supportAt(p.hx, p.hz);
    p.x = p.hx; p.z = p.hz;
    p.y = sup + (p.toppled ? p.lift : 0) + REST_EPS;
    p.ix = p.x; p.iy = p.y; p.iz = p.z;
    p.g.position.set(p.x, p.y, p.z);
    return p.y - sup;
  }
  function placeAllProps() {
    placementLog.length = 0;
    for (let i = 0; i < PROPS.length; i++) { const p = PROPS[i]; p.hx = p.ax; p.hz = p.az; p.toppled = false; p.tx = 0; p.tz = 0; }
    for (let i = 0; i < PROPS.length; i++) groundProp(PROPS[i]);
  }
  placeAllProps();

  /* ---------- ceramic plate shards (thrown plates shatter on first impact; broken plates disappear + reset with props) ---------- */
  const SHARDS = [];
  const SHARD_GEO = (() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.018, 0, 0, 0.020, 0, 0.006, 0.004, 0.002, 0.026], 3));
    g.computeVertexNormals();
    return g;
  })();
  const SHARD_MAT = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.52, metalness: 0.02, side: THREE.DoubleSide });
  function spawnShards(x, y, z, vx, vy, vz) {
    try {
      const n = 11;
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(SHARD_GEO, SHARD_MAT);
        m.castShadow = false; m.receiveShadow = true;
        m.position.set(x + (Math.random() - 0.5) * 0.06, Math.max(0.03, y + Math.random() * 0.03), z + (Math.random() - 0.5) * 0.06);
        const s = 0.55 + Math.random() * 0.95; m.scale.setScalar(s);
        m.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
        scene.add(m);
        SHARDS.push({
          m, s,
          vx: (vx || 0) * 0.16 + (Math.random() - 0.5) * 2.2,
          vy: 0.9 + Math.random() * 1.7 + Math.max(0, vy || 0) * 0.10,
          vz: (vz || 0) * 0.16 + (Math.random() - 0.5) * 2.2,
          wx: (Math.random() - 0.5) * 16, wy: (Math.random() - 0.5) * 12, wz: (Math.random() - 0.5) * 16,
          life: 0.85 + Math.random() * 0.55, max: 1.0
        });
      }
    } catch (e) { }
  }
  function updateShards(dt) {
    if (!SHARDS.length) return;
    for (let i = SHARDS.length - 1; i >= 0; i--) {
      const s = SHARDS[i], m = s.m;
      s.life -= dt;
      if (s.life <= 0) { try { scene.remove(m); } catch (e) { } SHARDS.splice(i, 1); continue; }
      s.vy -= 10.5 * dt;
      m.position.x += s.vx * dt; m.position.z += s.vz * dt; m.position.y += s.vy * dt;
      const fl = supportAt(m.position.x, m.position.z) + 0.006;
      if (m.position.y <= fl) {
        m.position.y = fl;
        if (s.vy < -0.35) { s.vy = -s.vy * 0.28; s.vx *= 0.62; s.vz *= 0.62; s.wx *= 0.5; s.wy *= 0.5; s.wz *= 0.5; }
        else { s.vy = 0; s.vx *= Math.exp(-dt * 5); s.vz *= Math.exp(-dt * 5); s.wx *= Math.exp(-dt * 4); s.wy *= Math.exp(-dt * 4); s.wz *= Math.exp(-dt * 4); }
      }
      m.rotation.x += s.wx * dt; m.rotation.y += s.wy * dt; m.rotation.z += s.wz * dt;
      const k = s.life < 0.25 ? Math.max(0.05, s.life / 0.25) : 1;
      m.scale.setScalar(s.s * k);
    }
  }
  function clearShards() {
    for (let i = 0; i < SHARDS.length; i++) { try { scene.remove(SHARDS[i].m); } catch (e) { } }
    SHARDS.length = 0;
  }
  function breakPlate(p, x, y, z, vx, vy, vz, silent) {
    if (!p || p.kind !== 'plate' || p.broken) return false;
    if (CARRY.id === p.id) { CARRY.id = -1; window.__carryK = 0; }
    p.broken = true; p.thrown = false; p.held = false; p.heldBy = ''; p.rest = true; p.needFinal = false;
    p.vx = p.vy = p.vz = 0; p.rvx = p.rvz = 0; p.ay = 0; p.owner = ''; p.thrower = '';
    try { p.g.visible = false; } catch (e) { }
    REMOTE_TGT.delete(p.id);
    spawnShards(x == null ? p.x : x, y == null ? (p.y + 0.03) : y, z == null ? p.z : z, vx || 0, vy || 0, vz || 0);
    try {
      if (typeof sfx === 'function') { sfx('clat_ceramic', 0.95, 1.04); sfx('clat_ceramic', 0.55, 1.48); }
    } catch (e) { }
    if (!silent) { try { propNetSend({ t: 'propBreak', id: p.id, by: myTag() }); } catch (e) { } }
    return true;
  }

  /* ---------- collectible red plastic drink bottles (E collects into inventory; consumed with key 7 / stash slot) ----------
     Rounded translucent pink-red plastic bottle + darker filled liquid + white cap + printed label, sitting on real surfaces.
     Uses plastic clink/pickup cues only (no glass sounds). */
  const RED_DRINKS = [];
  function buildRedDrink(idx, lx, lz) {
    const K2 = WORLD_SCALE;
    const wx = lx * K2, wz = lz * K2;
    const wy = (typeof supportAt === 'function' ? supportAt(wx, wz) : 0) + 0.002;
    const g = new THREE.Group(); g.name = 'redDrink' + idx; g.position.set(wx, wy, wz); g.rotation.y = 0.35 + idx * 0.8; scene.add(g);
    // rounded plastic body profile (lathe: base -> bulged belly -> shoulder -> neck)
    const prof = [[0.0, 0.0], [0.030, 0.0], [0.040, 0.012], [0.044, 0.045], [0.045, 0.085], [0.042, 0.125], [0.035, 0.155], [0.024, 0.174], [0.020, 0.186]];
    const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg || 20);
    const liquidMat = new THREE.MeshStandardMaterial({ color: 0xe51f4d, roughness: 0.24, metalness: 0.02, transparent: true, opacity: 0.92, emissive: 0x5a0618, emissiveIntensity: 0.22 });
    const liquid = new THREE.Mesh(lathe(prof.map(p => [p[0] * 0.90, Math.min(p[1], 0.165)]), 18), liquidMat); liquid.position.y = 0.004; liquid.castShadow = false; g.add(liquid);
    const plasticMat = new THREE.MeshPhysicalMaterial({ color: 0xff6f8f, roughness: 0.16, metalness: 0.0, transparent: true, opacity: 0.56, clearcoat: 0.85, clearcoatRoughness: 0.12, side: THREE.DoubleSide });
    const body = new THREE.Mesh(lathe(prof, 22), plasticMat); body.castShadow = true; body.receiveShadow = false; g.add(body);
    // moulded base foot ring + shoulder seam band
    const ringM = new THREE.MeshStandardMaterial({ color: 0xffd7e1, roughness: 0.3, metalness: 0.0, transparent: true, opacity: 0.62 });
    const foot = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.0035, 6, 20), ringM); foot.rotation.x = Math.PI / 2; foot.position.y = 0.006; g.add(foot);
    // wrap-around printed label (cream + pink band + berry/heart motif + RED text)
    const labelTex = canvasTex(256, 128, (c, w, h) => {
      c.fillStyle = '#fff3f4'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#ff2f5e'; c.fillRect(0, 0, w, 18); c.fillRect(0, h - 18, w, 18);
      c.fillStyle = '#ff5c7c'; c.beginPath(); c.arc(52, h / 2, 30, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(52, h / 2, 18, 0, 7); c.fill();
      c.fillStyle = '#ff2f5e'; c.beginPath(); c.arc(46, h / 2 - 5, 8, 0, 7); c.arc(58, h / 2 - 5, 8, 0, 7); c.moveTo(37, h / 2); c.lineTo(52, h / 2 + 18); c.lineTo(67, h / 2); c.fill();
      c.fillStyle = '#c9123a'; c.font = '900 46px Arial'; c.textAlign = 'center'; c.fillText('RED', w / 2 + 38, h / 2 + 4);
      c.font = '700 16px Arial'; c.fillStyle = '#ff3d68'; c.fillText('BERRY DRINK', w / 2 + 38, h / 2 + 26);
      c.font = '600 10px Arial'; c.fillStyle = '#a55'; c.fillText('+20% HP', w / 2 + 38, h / 2 - 26);
    });
    const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.42, metalness: 0.0, emissive: 0xffffff, emissiveMap: labelTex, emissiveIntensity: 0.12 });
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0448, 0.0456, 0.072, 22, 1, true), labelMat); label.position.y = 0.090; g.add(label);
    // white ridged screw cap + tamper ring
    const capMat = new THREE.MeshStandardMaterial({ color: 0xf7f5f2, roughness: 0.34, metalness: 0.02 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.024, 0.024, 18), capMat); cap.position.y = 0.198; cap.castShadow = true; g.add(cap);
    const capRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0025, 6, 18), capMat); capRing.rotation.x = Math.PI / 2; capRing.position.y = 0.186; g.add(capRing);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const rib = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.018, 0.0022), capMat); rib.position.set(Math.cos(a) * 0.0236, 0.198, Math.sin(a) * 0.0236); rib.rotation.y = -a; g.add(rib); }
    // soft visibility glow sprite (no extra light: light count stays constant)
    try {
      const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gx = gc.getContext('2d');
      const gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,110,145,.55)'); gr.addColorStop(1, 'rgba(255,80,120,0)');
      gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      sp.scale.set(0.42, 0.42, 1); sp.position.y = 0.10; g.add(sp);
    } catch (e) { }
    const c = { idx, g, x: wx, y: wy, z: wz, collected: false, name: 'redDrink' + idx };
    RED_DRINKS.push(c);
    try {
      if (window.__interact && typeof window.__interact.add === 'function') window.__interact.add({
        id: 'reddrink_' + idx, owner: 'props',
        pos: () => (c.collected ? null : [[c.x, c.y + 0.105, c.z]]),
        reach: 1.5, dot: 0.76,
        can: () => !c.collected && canInteractProps(),
        prompt: () => (c.collected ? '' : (IS_MOBILE ? 'TAP USE — TAKE RED DRINK' : 'E — take red drink')),
        use: () => collectRedDrink(c)
      });
    } catch (e) { }
    return c;
  }
  function collectRedDrink(c) {
    if (!c || c.collected) return false;
    c.collected = true;
    try { if (c.g) c.g.visible = false; } catch (e) { }
    try {
      if (window.__consumables && typeof window.__consumables.addRedDrink === 'function') window.__consumables.addRedDrink(1);
      else window.__pendingRedDrinks = (window.__pendingRedDrinks || 0) + 1;
    } catch (e) { }
    try { if (typeof sfx === 'function') { sfx('clat_plastic', 0.6, 1.18); sfx('pickup', 0.85); } } catch (e) { }
    try { if (typeof poseAct === 'function') poseAct('use', 0.45); } catch (e) { }
    try { if (typeof showToast === 'function') showToast('RED DRINK COLLECTED - DRINK IT FROM YOUR STASH (KEYS 4-7)', true); } catch (e) { }
    return true;
  }
  // three collectibles: bedroom floor near spawn, living dining table, kitchen sink counter
  buildRedDrink(0, -0.92, 0.36);
  buildRedDrink(1, 1.22, 5.12);
  buildRedDrink(2, -2.60, 5.58);
  window.__redDrinks = {
    list: RED_DRINKS,
    collect: (i) => collectRedDrink(RED_DRINKS[i | 0]),
    reset: () => { for (let i = 0; i < RED_DRINKS.length; i++) { const c = RED_DRINKS[i]; c.collected = false; if (c.g) c.g.visible = true; } return RED_DRINKS.length; },
    state: () => RED_DRINKS.map(c => ({ idx: c.idx, x: +c.x.toFixed(2), y: +c.y.toFixed(2), z: +c.z.toFixed(2), collected: c.collected, visible: !!(c.g && c.g.visible) }))
  };

  /* ---------- pedestal fan: toppleable — ONLY the blade cage/head detaches; X-stand + pole stay upright ---------- */
  const FAN = {
    g: null, head: null, cage: null,
    x: -0.84 * K, z: -1.24 * K, rad: 0.5 * K, ang: 0, av: 0, dx: 0, dz: 1,
    toppled: false, col: null, cd: 0, rvx: 0, rvz: 0,
    restY: 0.238 * K, sim: null,
    homePos: new THREE.Vector3(), homeQuat: new THREE.Quaternion()
  };
  try {
    if (typeof fanBlades !== 'undefined' && fanBlades && fanBlades.parent && fanBlades.parent.parent) {
      FAN.head = fanBlades.parent;        // original head group (motor housing + cage)
      FAN.g = fanBlades.parent.parent;    // stationary fan root: base, pole and control box never move
    }
  } catch (e) { }
  FAN.col = (colliders || []).find(c => !c.off && Math.abs(c.top - 1.30 * K) < 0.05 && c.x1 > -1.2 * K && c.x2 < -0.5 * K && c.z1 > -1.6 * K && c.z2 > -0.9 * K) || null;
  if (FAN.g) { FAN.g.userData.baseRx = FAN.g.rotation.x; FAN.g.userData.baseRz = FAN.g.rotation.z; }

  // part_08's static mesh merge baked the original head/cage meshes into worldRoot's merged meshes
  // (only the transparent blade rotor is skipped). Rebuild the cage as its own dynamic group, move the
  // live blade rotor into it, and carve the baked head triangles back out of the merged geometry so the
  // stand stays behind with no ghost cage.
  function fanClipRegion(center, radius) {
    if (typeof worldRoot === 'undefined' || !worldRoot) return;
    const r2 = radius * radius;
    const probe = new THREE.Sphere(center.clone(), radius);
    worldRoot.traverse((o) => {
      if (!o.isMesh || o.name !== 'merged' || !o.geometry) return;
      const geo = o.geometry, pos = geo.attributes.position;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      if (geo.boundingSphere && !geo.boundingSphere.intersectsSphere(probe)) return;
      const idx = geo.index, triCount = idx ? idx.count / 3 : pos.count / 3;
      const insideV = (i) => {
        const dx = pos.getX(i) - center.x, dy = pos.getY(i) - center.y, dz = pos.getZ(i) - center.z;
        return dx * dx + dy * dy + dz * dz <= r2;
      };
      const keep = [];
      for (let t = 0; t < triCount; t++) {
        const ia = idx ? idx.getX(t * 3) : t * 3, ib = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, ic = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        if (insideV(ia) && insideV(ib) && insideV(ic)) continue;
        keep.push(ia, ib, ic);
      }
      if (keep.length === triCount * 3) return;
      if (!keep.length) { if (o.parent) o.parent.remove(o); return; }
      const ng = new THREE.BufferGeometry();
      const n = keep.length;
      for (const name in geo.attributes) {
        const a = geo.attributes[name], is = a.itemSize;
        const arr = new Float32Array(n * is);
        for (let k = 0; k < n; k++) {
          const ii = keep[k];
          for (let c = 0; c < is; c++) arr[k * is + c] = c === 0 ? a.getX(ii) : c === 1 ? a.getY(ii) : c === 2 ? a.getZ(ii) : a.getW(ii);
        }
        ng.setAttribute(name, new THREE.BufferAttribute(arr, is));
      }
      ng.computeBoundingSphere(); ng.computeBoundingBox();
      o.geometry = ng;
    });
  }
  function fanBuildCage() {
    const cg = new THREE.Group();
    const fm = P2.plastic('fanwhite', 0xefede7, { roughness: 0.42 });
    const fc = P2.plastic('fancream', 0xd0cec8, { roughness: 0.55 });
    // motor housing + oscillation knob (head-local units, same layout as the part_02 build)
    cyl(0.048, 0.054, 0.10, fm, 0, 0, -0.085, { rx: HALF_PI, parent: cg });
    sph(0.048, fm, 0, 0, -0.135, { parent: cg, sc: [1, 1, 0.7] });
    cyl(0.010, 0.010, 0.03, fc, 0, 0.055, -0.10, { parent: cg, cast: false });
    // cage rings + radial spokes
    for (const [r, zz, tb] of [[0.22, 0.082, 0.0065], [0.22, 0.02, 0.0065], [0.08, 0.094, 0.0055], [0.155, 0.090, 0.0045]]) {
      mesh(new THREE.TorusGeometry(r, tb, 6, 36), fm, 0, 0, zz, { parent: cg });
    }
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; box(0.005, 0.21, 0.004, fm, Math.sin(a) * 0.148, Math.cos(a) * 0.148, 0.090, { parent: cg, rz: -a, cast: false }); }
    cyl(0.048, 0.054, 0.022, fm, 0, 0, 0.096, { rx: HALF_PI, parent: cg });
    // front badge disc + centre grille cap + hub
    cyl(0.026, 0.026, 0.008, fc, 0, 0, 0.108, { rx: HALF_PI, parent: cg, seg: 16, cast: false });
    cyl(0.012, 0.012, 0.011, chrome, 0, 0, 0.111, { rx: HALF_PI, parent: cg, seg: 12, cast: false });
    cyl(0.028, 0.030, 0.048, fm, 0, 0, 0.068, { rx: HALF_PI, parent: cg });
    // live 5-blade rotor (part_03 keeps spinning fanBlades.rotation.z)
    if (typeof fanBlades !== 'undefined' && fanBlades) {
      fanBlades.visible = true;
      fanBlades.position.set(0, 0, 0.032);
      fanBlades.rotation.x = 0; fanBlades.rotation.y = 0;
      cg.add(fanBlades);
    }
    cg.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return cg;
  }
  if (FAN.head) {
    FAN.head.updateWorldMatrix(true, false);
    FAN.head.getWorldPosition(FAN.homePos);
    FAN.head.getWorldQuaternion(FAN.homeQuat);
    if (typeof worldRoot !== 'undefined' && worldRoot) {
      worldRoot.updateMatrixWorld(true);
      fanClipRegion(worldRoot.worldToLocal(FAN.homePos.clone()), 0.285);
    }
    const cage = fanBuildCage();
    cage.scale.setScalar(K);
    cage.position.copy(FAN.homePos);
    cage.quaternion.copy(FAN.homeQuat);
    cage.matrixAutoUpdate = true;
    scene.add(cage);
    FAN.cage = cage;
    FAN.head.visible = false;   // anything left in the old head was baked into the merged mesh (already clipped)
  }
  const _fanQ = new THREE.Quaternion(), _fanV = new THREE.Vector3();
  function fanCageBlocked(x, z) {
    const r = 0.19 * K;
    if (typeof inWorld === 'function' && !inWorld(x, z, r + 0.04)) return true;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.off || c === FAN.col || c.top <= 0.35) continue;
      const cx = x < c.x1 ? c.x1 : (x > c.x2 ? c.x2 : x);
      const cz = z < c.z1 ? c.z1 : (z > c.z2 ? c.z2 : z);
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  function fanTopple(dx, dz, silent) {
    if (FAN.toppled) return;
    const L = Math.hypot(dx, dz) || 1;
    const nx = dx / L, nz = dz / L;
    FAN.dx = nx; FAN.dz = nz; FAN.toppled = true;
    if (FAN.cage) {
      const c = FAN.cage;
      FAN.sim = {
        x: c.position.x, y: c.position.y, z: c.position.z,
        vx: nx * 2.1, vy: 1.45, vz: nz * 2.1,
        wx: nz * 6.5, wy: nx * 1.7 - nz * 1.1 + 1.6, wz: -nx * 6.5,
        onFloor: false, settled: false, hits: 0,
        tq: new THREE.Quaternion()
      };
    }
    if (!silent) {
      if (typeof sfx === 'function') sfx('impact', 0.55);
      if (typeof showToast === 'function') showToast('FAN TOPPLED!', false);
      propNetSend({ t: 'propTopple', id: 'fan', dx: FAN.dx, dz: FAN.dz });
    }
  }
  function fanReset() {
    FAN.toppled = false; FAN.ang = 0; FAN.av = 0; FAN.dx = 0; FAN.dz = 1; FAN.sim = null;
    if (FAN.col) FAN.col.off = false;
    if (FAN.cage) {
      FAN.cage.position.copy(FAN.homePos);
      FAN.cage.quaternion.copy(FAN.homeQuat);
      FAN.cage.visible = true;
    }
    if (FAN.g) { FAN.g.rotation.x = FAN.g.userData.baseRx || 0; FAN.g.rotation.z = FAN.g.userData.baseRz || 0; }
  }

  /* ---------- network (protocol compatible; rows append yaw/toppled/ay) ---------- */
  function myTag() { return (MP && MP.myId) ? MP.myId : 'me'; }
  function propNetSend(msg) {
    if (typeof mpNetActive !== 'function' || !mpNetActive()) return;
    if (MP.isHost) { if (typeof mpRelay === 'function') mpRelay(msg, null); }
    else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
  }
  function propById(raw) {
    const id = (typeof raw === 'number') ? (raw | 0) : parseInt(raw, 10);
    if (!(id >= 0) || id >= PROPS.length) return null;
    const p = PROPS[id];
    return (p && p.id === id) ? p : null;
  }
  function applyPropMsg(d) {
    if (!d || !d.t) return false;
    const me = myTag();
    if (d.t === 'prop') {
      if (Array.isArray(d.u) && (!d.i || d.i !== me)) {
        for (let k = 0; k < d.u.length; k++) {
          const row = d.u[k]; if (!row) continue;
          const p = propById(row[0]);
          if (p && !p.broken && !p.held && !(p.heldBy && p.heldBy === me)) {
            p.owner = d.i || ''; p.rest = false; REMOTE_TGT.set(p.id, row);
          }
        }
      }
      return true;
    }
    if (d.t === 'propBreak') {
      const p = propById(d.id); if (!p) return true;   // removed / out-of-range ids are ignored safely
      if (!p.broken) breakPlate(p, p.x, p.y + p.hy, p.z, 0, 0, 0, true);
      return true;
    }
    if (d.t === 'propThrow') {
      const p = propById(d.id); if (!p || p.broken) return true;
      if (d.by && d.by === me) return true;
      REMOTE_TGT.delete(p.id);
      p.held = false; p.heldBy = ''; p.rest = false; p.owner = d.by || ''; p.thrower = d.by || '';
      p.thrown = true;
      p.x = +d.x || 0; p.y = +d.y || 0; p.z = +d.z || 0;
      p.vx = +d.vx || 0; p.vy = +d.vy || 0; p.vz = +d.vz || 0;
      p.yaw = +d.yaw || 0; p.ay = +d.ay || 0;
      p.rx = +d.rx || 0; p.rz = +d.rz || 0; p.rvx = +d.rvx || 0; p.rvz = +d.rvz || 0;
      p.toppled = !!d.tp;
      p.tdx = d.tdx === undefined ? 0 : +d.tdx; p.tdz = d.tdz === undefined ? 1 : +d.tdz;
      if (p.toppled) {
        if (d.tx !== undefined && d.tz !== undefined) { p.tx = +d.tx || 0; p.tz = +d.tz || 0; }
        else setToppleTilt(p, p.tdx, p.tdz);
      } else { p.tx = 0; p.tz = 0; }
      p.hitCd = 0.15; p.age = 0.12; p.needFinal = true; p.onGround = false;
      p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
      return true;
    }
    if (d.t === 'propGrab') {
      const p = propById(d.id); if (!p || p.broken) return true;
      if (d.by && d.by === me) return true;
      if (d.by) {
        p.held = false; p.heldBy = d.by; p.rest = false; p.owner = d.by; p.vx = p.vy = p.vz = 0;
      } else {
        p.heldBy = ''; p.held = false; p.rest = false; p.owner = ''; p.thrower = '';
        p.vx = p.vy = p.vz = 0;
      }
      return true;
    }
    if (d.t === 'propTopple') { fanTopple(d.dx || 0, d.dz || 1, true); return true; }
    return false;
  }
  (function wrapExtra() {
    const prev = (typeof handleExtraMsg === 'function') ? handleExtraMsg : null;
    handleExtraMsg = function (d) { if (applyPropMsg(d)) return true; return prev ? prev(d) : false; };
  })();
  // also wrap mpLeave to drop carried state cleanly
  (function wrapLeave() {
    if (typeof mpLeave !== 'function') return;
    const prev = mpLeave;
    mpLeave = function (silent) {
      CARRY.id = -1; window.__carryK = 0; REMOTE_TGT.clear();
      for (let i = 0; i < PROPS.length; i++) { PROPS[i].held = false; PROPS[i].heldBy = ''; }
      return prev(silent);
    };
  })();

  /* ---------- helpers ---------- */
  function wake(p) { p.rest = false; p.needFinal = true; }
  // target tilt for a toppled prop. Bottles/cans/cups are round so any horizontal axis works; the dumbbell's long
  // axis is local X, so it must roll about X (tx) — tilting it about Z would stand it on one weight and bury
  // the other end in the floor. Its lift (0.06) is the weight radius, matching that roll.
  function setToppleTilt(p, nx, nz) {
    if (!p.cfg.canTopple) { p.toppled = false; p.tx = 0; p.tz = 0; return; }
    p.toppled = true;
    if (p.kind === 'dumbbell') { p.tx = nz >= 0 ? HALF_PI : -HALF_PI; p.tz = 0; return; }
    p.tx = HALF_PI * nz; p.tz = -HALF_PI * nx;
  }
  function topple(p, dx, dz, spin) {
    const L = Math.hypot(dx, dz) || 1;
    const nx = dx / L, nz = dz / L;
    const was = p.toppled;
    p.tdx = nx; p.tdz = nz;
    setToppleTilt(p, nx, nz);
    const s = (spin == null ? 8.5 : spin) * (was ? 0.3 : 1);
    if (p.kind === 'dumbbell') { p.rvx += (nz >= 0 ? 1 : -1) * s * 0.8; p.rvz = 0; }
    else { p.rvx += nz * s; p.rvz += -nx * s; }
    if (!was) p.ay += (Math.random() - 0.5) * 7;
    p.rest = false; p.needFinal = true;
  }
  function fanNearPlayer() {
    if (FAN.toppled) return false;
    return Math.hypot(FAN.x - player.x, FAN.z - player.z) < FAN.rad + 0.32 * K;
  }
  function propSurfaceDist(p) {
    // horizontal distance from the player to the prop's surface (prop radius subtracted)
    const dx = p.x - player.x, dz = p.z - player.z;
    return Math.hypot(dx, dz) - p.rad2;
  }
  function propInReach(p) {
    if (propSurfaceDist(p) > GRAB_REACH) return false;
    const chestY = player.y + 1.05;                 // chest height; camera/eye sits above it
    const cy = p.y + p.hy;                          // prop centre
    if (cy > chestY + GRAB_UP) return false;        // no grabbing props on a high shelf from the floor
    if (cy < chestY - GRAB_DOWN) return false;      // no grabbing floor props while standing on furniture
    return true;
  }
  function propAimDot(p) {
    if (typeof aimDotTo === 'function') return aimDotTo(p.x, p.y + p.hy, p.z);
    if (typeof lookingAt === 'function') return lookingAt(p.x, p.y + p.hy, p.z, GRAB_DOT) ? 1 : 0;
    return 1;
  }
  function propAimed(p) { return propAimDot(p) >= GRAB_DOT; }
  function nearestProp(maxDist, face) {
    const reach = (maxDist == null ? GRAB_REACH : maxDist);
    let best = null, bestDot = -1, bestD = 1e9;
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.broken || p.held || p.heldBy) continue;
      const hd = propSurfaceDist(p);
      if (hd > reach) continue;
      const chestY = player.y + 1.05, cy = p.y + p.hy;
      if (cy > chestY + GRAB_UP || cy < chestY - GRAB_DOWN) continue;
      if (face) {
        const dot = propAimDot(p);
        if (dot < GRAB_DOT) continue;
        // prefer the prop closest to the centre of the view; break near-ties by distance
        if (dot > bestDot + 0.01 || (Math.abs(dot - bestDot) <= 0.01 && hd < bestD)) {
          best = p; bestDot = dot; bestD = hd;
        }
      } else if (hd < bestD) {
        best = p; bestD = hd;
      }
    }
    return best;
  }
  function propBlocked(x, z, y, rad) {
    if (!inWorld(x, z, rad * 0.55 + 0.03)) return true;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i]; if (c.off) continue;
      if (c.top <= y + 0.06) continue;
      const cx = x < c.x1 ? c.x1 : x > c.x2 ? c.x2 : x;
      const cz = z < c.z1 ? c.z1 : z > c.z2 ? c.z2 : z;
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < rad * rad) return true;
    }
    return false;
  }
  function eyeForward(out) {
    const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
    out.fx = -Math.sin(player.yaw) * cp; out.fy = sp; out.fz = -Math.cos(player.yaw) * cp;
  }
  function settingsOpen() { return typeof window.__settings !== 'undefined' && window.__settings.state && window.__settings.state().open; }
  function canInteractProps() {
    if (!playing || seated || (typeof FIGHT !== 'undefined' && (FIGHT.dead || FIGHT.downed))) return false;
    if (typeof anyModalOpen === 'function' && anyModalOpen()) return false;
    if (window.__cutscene && window.__cutscene.active) return false;
    if (window.__screen && window.__screen.state && window.__screen.state().focus) return false;
    return true;
  }

  /* ---------- grab / carry / throw ---------- */
  function grab(p) {
    if (CARRY.id >= 0 || !p || p.broken || p.held || p.heldBy) return false;
    if (!propInReach(p) || !propAimed(p)) return false;   // must be right next to it AND aimed at it
    CARRY.id = p.id; window.__carryK = 1;
    p.held = true; p.heldBy = myTag(); p.owner = myTag(); p.thrower = '';
    p.thrown = false; p.rest = false; p.needFinal = true;
    p.vx = p.vy = p.vz = 0; p.ay = 0; p.rvx = p.rvz = 0;
    p.toppled = false; p.tx = 0; p.tz = 0; p.rx = 0; p.rz = 0;
    p.hitCd = 0; p.age = 0;
    REMOTE_TGT.delete(p.id);
    if (typeof sfx === 'function') sfx('pickup', 0.85);
    propNetSend({ t: 'propGrab', id: p.id, by: p.heldBy });
    return true;
  }
  function releaseCarry(drop) {
    if (CARRY.id < 0) return null;
    const p = PROPS[CARRY.id]; CARRY.id = -1; window.__carryK = 0;
    if (!p) return null;
    p.held = false; p.heldBy = '';
    if (drop) {
      p.owner = myTag(); p.thrower = ''; p.thrown = false; p.rest = false; p.needFinal = true;
      p.toppled = false; p.tx = 0; p.tz = 0; p.rx = 0; p.rz = 0; p.rvx = p.rvz = 0; p.ay = 0;
      p.y = supportAt(p.x, p.z) + 0.03;
      p.vx = 0; p.vz = 0; p.vy = 0;
      p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(0, p.yaw, 0);
      propNetSend({ t: 'propGrab', id: p.id, by: '' });
      if (typeof sfx === 'function') sfx('step', 0.5);
    }
    return p;
  }
  function throwHeld() {
    if (CARRY.id < 0) return false;
    const p = PROPS[CARRY.id]; if (!p || p.broken) return false;
    eyeForward(TMP);
    const fx = TMP.fx, fy = TMP.fy, fz = TMP.fz;
    releaseCarry(false);
    const me = myTag();
    const hs = Math.hypot(fx, fz) || 1;
    const nx = fx / hs, nz = fz / hs;
    p.owner = me; p.thrower = me; p.thrown = true; p.rest = false; p.needFinal = true; p.hitCd = 0; p.age = 0;
    p.vx = fx * 8.6 + player.vx * 0.4; p.vy = fy * 8.6 + 0.9; p.vz = fz * 8.6 + player.vz * 0.4;
    p.yaw = player.yaw + Math.PI; p.ay = (Math.random() - 0.5) * 16 + (p.cfg.round ? -9 : 0);
    p.toppled = !!p.cfg.canTopple;
    p.tdx = nx; p.tdz = nz;
    if (p.toppled) setToppleTilt(p, nx, nz); else { p.tx = 0; p.tz = 0; }
    if (p.kind === 'dumbbell') { p.rvx = (nz >= 0 ? 1 : -1) * 7 + (Math.random() - 0.5) * 5; p.rvz = 0; }
    else { p.rvx = nz * 7 + (Math.random() - 0.5) * 9; p.rvz = -nx * 7 + (Math.random() - 0.5) * 9; }
    p.onGround = false;
    p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
    if (typeof poseAct === 'function') poseAct('throw', 0.45);
    if (typeof sfx === 'function') sfx('swing_light', 0.7);
    propNetSend({
      t: 'propThrow', id: p.id, i: me, by: me,
      x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2),
      vx: +p.vx.toFixed(2), vy: +p.vy.toFixed(2), vz: +p.vz.toFixed(2),
      rx: +p.rx.toFixed(2), rz: +p.rz.toFixed(2), rvx: +p.rvx.toFixed(2), rvz: +p.rvz.toFixed(2),
      yaw: +p.yaw.toFixed(2), ay: +p.ay.toFixed(2), tp: p.toppled ? 1 : 0,
      tdx: +p.tdx.toFixed(2), tdz: +p.tdz.toFixed(2), tx: +p.tx.toFixed(2), tz: +p.tz.toFixed(2)
    });
    return true;
  }
  function tryUse() {
    if (!canInteractProps()) return false;
    if (CARRY.id >= 0) return throwHeld();
    const p = nearestProp(GRAB_REACH, true);
    return p ? grab(p) : false;
  }

  /* ---------- input: E grab/drop, G throw, click throw while carrying ---------- */
  // E is NOT handled here: part_03's doUse() routes furniture/sit/door/dog/etc. first and only falls back
  // to props (tryUse/grab) when nothing else applies. Grabbing/dropping in this capture listener used to
  // steal E from sitting and every other interaction whenever a prop happened to be nearby.
  addEventListener('keydown', e => {
    if (typeof window.__uiTyping === 'function' && window.__uiTyping(e)) return;
    if (e.repeat) return;
    if (e.code === 'KeyG' && CARRY.id >= 0 && canInteractProps()) {
      if (throwHeld()) { e.stopImmediatePropagation(); e.preventDefault(); }
    }
  }, true);
  addEventListener('mousedown', e => {
    if (CARRY.id >= 0 && canInteractProps() && e.target === renderer.domElement) {
      if (throwHeld()) { e.stopImmediatePropagation(); e.preventDefault(); }
    }
  }, true);

  /* ---------- collision response ---------- */
  function resolveColliders(p) {
    const rad = p.rad2;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i]; if (c.off) continue;
      if (c.top <= p.y + 0.06) continue;
      const cx = p.x < c.x1 ? c.x1 : p.x > c.x2 ? c.x2 : p.x;
      const cz = p.z < c.z1 ? c.z1 : p.z > c.z2 ? c.z2 : p.z;
      const dx = p.x - cx, dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rad * rad) continue;
      // a thrown plate shatters on its first wall/furniture impact
      if (p.kind === 'plate' && p.thrown && !p.broken) { breakPlate(p, p.x, Math.max(p.y + 0.03, 0.08), p.z, p.vx, p.vy, p.vz); return; }
      let nx, nz, push;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; push = rad - d;
      } else {
        const dl = p.x - c.x1, dr = c.x2 - p.x, dn = p.z - c.z1, df = c.z2 - p.z;
        const mn = Math.min(dl, dr, dn, df);
        if (mn === dl) { nx = -1; nz = 0; push = dl + rad; }
        else if (mn === dr) { nx = 1; nz = 0; push = dr + rad; }
        else if (mn === dn) { nx = 0; nz = -1; push = dn + rad; }
        else { nx = 0; nz = 1; push = df + rad; }
      }
      p.x += nx * push; p.z += nz * push;
      const vn = p.vx * nx + p.vz * nz;
      if (vn < 0) {
        const e = 0.28;
        p.vx -= (1 + e) * vn * nx; p.vz -= (1 + e) * vn * nz;
        p.ay *= 0.8;
        if (-vn > 2.4 && p.onGround !== undefined) {
          if (typeof sfx === 'function') sfx('impact', clamp(-vn / 18, 0.15, 0.4));
        }
      }
    }
  }

  function hardLandTopple(p, hSp) {
    if (hSp > 0.5) topple(p, p.vx, p.vz, 6.5);
    else {
      let dx = p.rvx, dz = -p.rvz;
      if (Math.abs(dx) + Math.abs(dz) < 0.1) { dx = 0.01; dz = 1; }
      topple(p, dx, dz, 6.5);
    }
  }

  function stepProp(p, dt) {
    const cfg = p.cfg;
    p.vy -= GRAV_P * dt;
    // horizontal integration: world bounds slide + collider penetration resolve (keeps tangential velocity)
    const px0 = p.x, pz0 = p.z;
    p.x += p.vx * dt; p.z += p.vz * dt;
    const m = p.rad2 * 0.55 + 0.03;
    if (!inWorld(p.x, p.z, m)) {
      if (inWorld(px0, p.z, m)) { p.x = px0; p.vx = -p.vx * 0.3; }
      else if (inWorld(p.x, pz0, m)) { p.z = pz0; p.vz = -p.vz * 0.3; }
      else { p.x = px0; p.z = pz0; p.vx = -p.vx * 0.3; p.vz = -p.vz * 0.3; }
      if (p.kind === 'plate' && p.thrown && !p.broken) { breakPlate(p, p.x, Math.max(p.y, 0.1), p.z, p.vx, p.vy, p.vz); return; }
    }
    resolveColliders(p);
    if (p.broken) return;
    // vertical integration + surface contact
    p.y += p.vy * dt;
    const sup = supportAt(p.x, p.z);
    const floorY = sup + (p.toppled ? p.lift : 0) + REST_EPS;
    let onGround = false;
    if (p.y <= floorY) {
      if (p.kind === 'plate' && p.thrown && !p.broken) { breakPlate(p, p.x, Math.max(sup + 0.03, p.y + 0.02), p.z, p.vx, p.vy, p.vz); return; }
      const iv = -p.vy;
      p.y = floorY;
      if (p.vy < 0) {
        const hSp = Math.hypot(p.vx, p.vz);
        if (iv > 2.2 && iv * cfg.rest > 0.85) {
          p.vy = iv * cfg.rest;
          p.vx *= 0.82; p.vz *= 0.82; p.rvx *= 0.85; p.rvz *= 0.85;
          if (typeof sfx === 'function') sfx(iv > 4.2 ? 'impact' : 'step', clamp(iv / 8, 0.3, 0.8));
          if (cfg.canTopple && !p.toppled && (iv > 3.0 || hSp > 1.3)) hardLandTopple(p, hSp);
        } else {
          if (iv > 1.0) {
            p.vx *= 0.86; p.vz *= 0.86;
            if (typeof sfx === 'function') sfx(iv > 2.6 ? 'impact' : 'step', clamp(iv / 6, 0.25, 0.65));
            if (cfg.canTopple && !p.toppled && (iv > 2.6 || hSp > 1.6)) hardLandTopple(p, hSp);
          }
          p.vy = 0;
          onGround = true;
        }
      } else { p.vy = 0; onGround = true; }
    }
    p.onGround = onGround;
    // tilt spring (topple target or upright settle) + yaw spin
    const tRx = p.toppled ? p.tx : 0, tRz = p.toppled ? p.tz : 0;
    if (onGround) {
      const stiff = p.toppled ? 42 : 90, damp = p.toppled ? 7.5 : 12;
      p.rvx += ((tRx - p.rx) * stiff - p.rvx * damp) * dt;
      p.rvz += ((tRz - p.rz) * stiff - p.rvz * damp) * dt;
    } else {
      const ad = Math.exp(-dt * 0.3);
      p.rvx *= ad; p.rvz *= ad;
    }
    p.rx += p.rvx * dt; p.rz += p.rvz * dt;
    p.yaw += p.ay * dt;
    // friction / rolling
    if (onGround) {
      if (p.toppled && cfg.round) {
        const f = Math.exp(-dt * cfg.rollMu);
        p.vx *= f; p.vz *= f;
        const perpX = -p.tdz, perpZ = p.tdx;
        const along = p.vx * perpX + p.vz * perpZ;
        const tAy = -along / (cfg.rad * K);
        p.ay += (tAy - p.ay) * Math.min(1, dt * 14);
      } else {
        const f = Math.exp(-dt * cfg.mu);
        p.vx *= f; p.vz *= f;
        p.ay *= Math.exp(-dt * 5);
      }
    } else {
      p.ay *= Math.exp(-dt * 0.35);
    }
    // sleep when slow and settled
    if (onGround) {
      const sp2 = p.vx * p.vx + p.vz * p.vz;
      const near = p.toppled ? (Math.abs(p.rx - tRx) < 0.14 && Math.abs(p.rz - tRz) < 0.14)
        : (Math.abs(p.rx) < 0.1 && Math.abs(p.rz) < 0.1);
      if (sp2 < 0.0036 && Math.abs(p.vy) < 0.2 && near && Math.abs(p.rvx) + Math.abs(p.rvz) < 1.5 && Math.abs(p.ay) < 0.8) {
        p.rest = true; p.needFinal = true;
        p.vx = p.vy = p.vz = 0; p.rvx = p.rvz = 0; p.ay = 0;
        p.rx = tRx; p.rz = tRz;
        p.y = sup + (p.toppled ? p.lift : 0) + REST_EPS;
        p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
        return;
      }
    }
    p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
  }

  function collidePropPairs() {
    const n = PROPS.length;
    for (let i = 0; i < n; i++) {
      const a = PROPS[i];
      if (a.broken || a.held || a.heldBy) continue;
      for (let j = i + 1; j < n; j++) {
        const b = PROPS[j];
        if (b.broken || b.held || b.heldBy) continue;
        if (a.rest && b.rest) continue;
        const dyy = a.y - b.y;
        if (dyy > 0.34 || dyy < -0.34) continue;
        let dx = b.x - a.x, dz = b.z - a.z;
        const minD = a.rad2 + b.rad2;
        const d2 = dx * dx + dz * dz;
        if (d2 >= minD * minD) continue;
        // thrown plate -> shatters on impact; any thrown prop hitting a resting (or thrown) plate shatters that plate
        {
          const aThrown = a.thrown && !a.rest, bThrown = b.thrown && !b.rest;
          let aGone = false, bGone = false;
          if (a.kind === 'plate' && aThrown && !a.broken) { breakPlate(a, a.x, a.y + 0.03, a.z, b.vx, b.vy, b.vz); aGone = true; }
          if (b.kind === 'plate' && !b.broken && (bThrown || aThrown)) { breakPlate(b, b.x, b.y + 0.03, b.z, a.vx, a.vy, a.vz); bGone = true; }
          if (aGone || bGone) continue;
        }
        if (a.broken) break;
        let d = Math.sqrt(d2);
        const aRt = REMOTE_TGT.has(a.id), bRt = REMOTE_TGT.has(b.id);
        if (aRt && bRt) continue;
        if (aRt) {
          if (b.rest || b.vx * b.vx + b.vz * b.vz < 0.16) continue;
          REMOTE_TGT.delete(a.id); a.rest = false; a.needFinal = true; a.owner = b.owner || a.owner;
        } else if (bRt) {
          if (a.rest || a.vx * a.vx + a.vz * a.vz < 0.16) continue;
          REMOTE_TGT.delete(b.id); b.rest = false; b.needFinal = true; b.owner = a.owner || b.owner;
        }
        if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
        const nx = dx / d, nz = dz / d;
        const overlap = minD - d;
        const ia = 1 / a.mass, ib = 1 / b.mass, isum = ia + ib;
        if (overlap > 0) {
          const sep = overlap * 0.82 / isum;
          a.x -= nx * sep * ia; a.z -= nz * sep * ia;
          b.x += nx * sep * ib; b.z += nz * sep * ib;
        }
        const rvx = b.vx - a.vx, rvz = b.vz - a.vz;
        const vn = rvx * nx + rvz * nz;
        if (vn < -0.05) {
          const imp = -(1 + 0.32) * vn / isum;
          a.vx -= nx * imp * ia; a.vz -= nz * imp * ia;
          b.vx += nx * imp * ib; b.vz += nz * imp * ib;
          const rel = -vn;
          a.ay += (nz * rvx - nx * rvz) * 0.5 / (a.rad2 + 0.06);
          b.ay -= (nz * rvx - nx * rvz) * 0.6 / (b.rad2 + 0.06);
          if (a.ay > 20) a.ay = 20; else if (a.ay < -20) a.ay = -20;
          if (b.ay > 20) b.ay = 20; else if (b.ay < -20) b.ay = -20;
          if (rel > 2.1) {
            if (b.cfg.canTopple && !b.toppled) topple(b, nx, nz, 5 + Math.min(7, rel));
            if (a.cfg.canTopple && !a.toppled && rel > 2.8) topple(a, -nx, -nz, 5 + Math.min(6, rel));
            if (rel > 2.5) b.vy += Math.min(1.5, rel * 0.12);
            if (typeof sfx === 'function' && rel > 3.2) sfx('impact', clamp(rel / 12, 0.18, 0.45));
          }
        }
        if (a.rest) { a.rest = false; a.needFinal = true; }
        if (b.rest) { b.rest = false; b.needFinal = true; }
      }
    }
  }

  /* ---------- player / remote-avatar bumps ---------- */
  function bumpLocal() {
    if (seated) return;
    const sp = Math.hypot(player.vx, player.vz);
    if (sp < 0.35) return;
    const pr = player.radius || 0.22;
    const fast = sp > 1.6 || MOVE.rollT > 0;
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.broken || p.held || p.heldBy) continue;
      if (p.y < player.y - 0.25 || p.y > player.y + 0.65) continue;
      let dx = p.x - player.x, dz = p.z - player.z;
      let d = Math.hypot(dx, dz);
      const minD = pr + p.rad2 + 0.02;
      if (d >= minD) continue;
      if (d < 1e-4) { dx = -Math.sin(player.yaw); dz = -Math.cos(player.yaw); d = 1; }
      const nx = dx / d, nz = dz / d;
      if (player.vx * nx + player.vz * nz < 0.05) continue;
      if (REMOTE_TGT.has(p.id)) REMOTE_TGT.delete(p.id);
      p.rest = false; p.needFinal = true; p.owner = myTag();
      p.x = player.x + nx * minD; p.z = player.z + nz * minD;
      if (fast) {
        p.vx = player.vx * 1.25 + nx * 0.9; p.vz = player.vz * 1.25 + nz * 0.9;
        p.vy = Math.max(p.vy, 0.8 + sp * 0.25);
        if (p.cfg.canTopple) topple(p, nx, nz, 6 + sp * 1.5);
        else p.ay += (Math.random() - 0.5) * 8;
        if (typeof sfx === 'function' && p.hitCd <= 0) { p.hitCd = 0.35; sfx('impact', 0.35); }
      } else {
        p.vx += (player.vx * 0.9 - p.vx) * 0.6 + nx * 0.25;
        p.vz += (player.vz * 0.9 - p.vz) * 0.6 + nz * 0.25;
        p.ay += (Math.random() - 0.5) * 2;
      }
    }
  }

  function remoteBumpVisit(r, id) {
    if (!r || !r.cur) return;
    const c = r.cur;
    if (r.__pbx === undefined) { r.__pbx = c.x; r.__pbz = c.z; r.__pbt = 0; }
    r.__pbt = (r.__pbt || 0) + FIXED_DT;
    let pvx = (c.x - r.__pbx) / r.__pbt, pvz = (c.z - r.__pbz) / r.__pbt;
    r.__pbx = c.x; r.__pbz = c.z; r.__pbt = 0;
    if (pvx > 8) pvx = 8; else if (pvx < -8) pvx = -8;
    if (pvz > 8) pvz = 8; else if (pvz < -8) pvz = -8;
    const sp = Math.hypot(pvx, pvz);
    r.__sp = sp;
    if (sp < 0.45) return;
    const feet = c.y || 0;
    const fast = sp > 1.6 || (r.tgt && r.tgt.rl);
    if (fast && !FAN.toppled && !(r.tgt && r.tgt.bl) && Math.hypot(FAN.x - c.x, FAN.z - c.z) < FAN.rad + 0.34 * K) {
      fanTopple(FAN.x - c.x, FAN.z - c.z, false);
    }
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.broken || p.held || p.heldBy) continue;
      if (p.y < feet - 0.25 || p.y > feet + 0.65) continue;
      let dx = p.x - c.x, dz = p.z - c.z;
      let d = Math.hypot(dx, dz);
      const minD = 0.24 + p.rad2 + 0.02;
      if (d >= minD) continue;
      if (d < 1e-4) { dx = pvx / sp; dz = pvz / sp; d = 1; }
      const nx = dx / d, nz = dz / d;
      if (pvx * nx + pvz * nz < 0.05) continue;
      if (REMOTE_TGT.has(p.id)) REMOTE_TGT.delete(p.id);
      p.rest = false; p.needFinal = true;
      p.x = c.x + nx * minD; p.z = c.z + nz * minD;
      p.vx += pvx * 0.85 + nx * 0.5; p.vz += pvz * 0.85 + nz * 0.5;
      if (fast) {
        if (p.cfg.canTopple && !p.toppled) topple(p, nx, nz, 5.5 + sp);
        p.vy = Math.max(p.vy, 0.5);
      }
    }
  }
  function bumpRemotes() {
    if (MP.remotes.size) MP.remotes.forEach(remoteBumpVisit);
  }

  /* ---------- fan interactions (fixed step) ---------- */
  function fanLocal() {
    if (FAN.toppled) return;
    const d = Math.hypot(FAN.x - player.x, FAN.z - player.z);
    if (d >= FAN.rad + 0.34 * K) return;
    if (CARRY.id >= 0 && canInteractProps()) { fanTopple(FAN.x - player.x, FAN.z - player.z, false); return; }
    const sp = Math.hypot(player.vx, player.vz);
    if (!MOVE.blocking && (sp > 1.6 || MOVE.rollT > 0)) fanTopple(FAN.x - player.x, FAN.z - player.z, false);
  }
  function fanPropHits() {
    if (FAN.toppled) return;
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.broken || p.held || p.heldBy || p.age < 0.05) continue;
      if (p.vx * p.vx + p.vz * p.vz < 4.84) continue;
      const dx = p.x - FAN.x, dz = p.z - FAN.z;
      const rr = FAN.rad * 0.78;
      if (dx * dx + dz * dz > rr * rr) continue;
      if (p.y > 1.7 * K) continue;
      fanTopple(p.vx, p.vz, false);
      p.vx = -p.vx * 0.32; p.vz = -p.vz * 0.32; p.vy = Math.max(p.vy, 1.0);
      if (p.kind === 'plate' && p.thrown && !p.broken) breakPlate(p, p.x, p.y + 0.03, p.z, p.vx, p.vy, p.vz);
      p.rest = false; p.needFinal = true;
      break;
    }
  }

  /* ---------- fast thrown props hitting players / remotes / bots ---------- */
  let HP_P = null;
  function remoteHitVisit(r, id) {
    const p = HP_P;
    if (!p || p.broken || p.hitCd > 0 || !r || !r.cur) return;
    if (id === p.owner || id === p.thrower) return;
    if (r.tgt && (r.tgt.dead || r.tgt.dn)) return;
    const c = r.cur;
    const dx = c.x - p.x, dz = c.z - p.z;
    const rr = 0.32 + p.rad2;
    if (dx * dx + dz * dz > rr * rr) return;
    const py = p.y + p.hy;
    const feet = c.y || 0;
    if (py < feet + 0.1 - p.rad2 || py > feet + 1.72 + p.rad2) return;
    p.hitCd = 0.8;
    const vx0 = p.vx, vz0 = p.vz;
    p.vx *= 0.35; p.vz *= 0.35; p.vy = Math.max(p.vy, 1.15); p.rest = false; p.needFinal = true;
    if (typeof spawnHitFx === 'function') spawnHitFx({ x: p.x, y: py, z: p.z }, { x: vx0, z: vz0 }, { heavy: false, blocked: false, weapon: 'prop' });
    if (typeof sfx === 'function') sfx('impact', 0.65);
    const msg = { t: 'hit', i: myTag(), to: id, d: 9, w: 'prop', a: 'light', kb: 3.6 };
    const isBot = !!r.isBot || (typeof id === 'string' && id.indexOf('bot') === 0);
    if (isBot) {
      if (MP.isHost || (typeof mpNetActive !== 'function' || !mpNetActive())) {
        if (typeof botRecvFight === 'function') botRecvFight(msg);
        if (typeof BOT !== 'undefined' && BOT && BOT.list) {
          for (let k = 0; k < BOT.list.length; k++) {
            const b = BOT.list[k];
            if (b && b.id === id) {
              const L = Math.hypot(vx0, vz0) || 1;
              b.vx = (b.vx || 0) + vx0 / L * 3.4; b.vz = (b.vz || 0) + vz0 / L * 3.4;
              break;
            }
          }
        }
      }
    }
    try { propNetSend(msg); } catch (e) { }
    if (p.kind === 'plate' && p.thrown && !p.broken) breakPlate(p, p.x, py, p.z, vx0, 0, vz0);
  }
  function propHits() {
    const me = myTag();
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.broken || p.held || p.heldBy || p.rest || p.hitCd > 0) continue;
      if (p.vx * p.vx + p.vy * p.vy + p.vz * p.vz < 20.25) continue;
      const py = p.y + p.hy;
      const own = p.thrower || p.owner || '';
      if (own !== me) {
        if (typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.dead || FIGHT.downed)) continue;
        const dx = player.x - p.x, dz = player.z - p.z;
        const rr = 0.34 + p.rad2;
        if (dx * dx + dz * dz > rr * rr) continue;
        if (py < player.y + 0.1 - p.rad2 || py > player.y + 1.78 + p.rad2) continue;
        p.hitCd = 0.8;
        const vx0 = p.vx, vz0 = p.vz;
        p.vx *= 0.35; p.vz *= 0.35; p.vy = Math.max(p.vy, 1.3); p.rest = false; p.needFinal = true;
        if (typeof spawnHitFx === 'function') spawnHitFx({ x: p.x, y: py, z: p.z }, { x: vx0, z: vz0 }, { heavy: false, blocked: false, weapon: 'prop' });
        if (typeof sfx === 'function') sfx('impact', 0.65);
        const atk = MP.remotes.get(own);
        if (typeof applyHit === 'function') applyHit({ i: own || 'prop', to: MP.myId, d: 9, w: 'prop', a: 'light', kb: 3.6 });
        if (!atk) {
          const L = Math.hypot(vx0, vz0) || 1;
          player.vx += vx0 / L * 2.8; player.vz += vz0 / L * 2.8;
        }
        if (p.kind === 'plate' && p.thrown && !p.broken) breakPlate(p, p.x, py, p.z, vx0, 0, vz0);
        continue;
      }
      if (MP.remotes.size) { HP_P = p; MP.remotes.forEach(remoteHitVisit); HP_P = null; }
    }
  }

  /* ---------- combat strike hook: knock/tumble props (and the fan) the swing actually reaches ---------- */
  function strikeBlocked(tx, ty, tz) {
    // line-of-sight from the player's hand/chest to a prop: furniture / walls between the two block the hit
    const ax = player.x, ay = player.y + 1.1, az = player.z;
    const dx = tx - ax, dy = ty - ay, dz = tz - az;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i]; if (c.off) continue;
      if (c.top <= ay + 0.02) continue;
      for (let s = 1; s <= 6; s++) {
        const t = s / 7;
        const px = ax + dx * t, py = ay + dy * t, pz = az + dz * t;
        if (py >= c.top - 0.01) continue;
        if (px > c.x1 - 0.02 && px < c.x2 + 0.02 && pz > c.z1 - 0.02 && pz < c.z2 + 0.02) return true;
      }
    }
    return false;
  }
  function strikeSweep(x, y, z, yaw, range, power) {
    if (range == null) range = 1.6;
    if (power == null) power = 1;
    if (y == null) y = player.y + 1.0;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const impBase = 3.2 + 3.4 * power;
    const doTopple = power >= 0.3;
    const chestY = player.y + 1.12;
    let hits = 0;
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.broken || p.held || p.heldBy) continue;
      const cy = p.y + p.hy;
      // only props around hand/torso height relative to the player (no shelf/floor reach-through)
      if (cy < chestY - 0.95 || cy > chestY + 0.85) continue;
      const dx = p.x - x, dz = p.z - z;
      const d = Math.hypot(dx, dz);
      // centre-to-centre reach without adding the prop's radius (old code stretched bat/katana hits to ~1.6 m)
      if (d > range + 0.06) continue;
      // 3D aim gate: the crosshair/view direction (yaw + pitch) must actually be on the prop
      let aimed = false;
      if (d < 0.28) aimed = typeof lookingAt !== 'function' || aimDotTo(p.x, cy, p.z) > 0.35;
      else if (typeof aimDotTo === 'function') aimed = aimDotTo(p.x, cy, p.z) >= 0.86;
      else aimed = (dx * fx + dz * fz) / (d || 1) > 0.7;
      if (!aimed) continue;
      if (strikeBlocked(p.x, cy, p.z)) continue;
      if (REMOTE_TGT.has(p.id)) REMOTE_TGT.delete(p.id);
      p.rest = false; p.needFinal = true; p.owner = myTag();
      let nx = fx * 0.8 + (dx / (d || 1)) * 0.2, nz = fz * 0.8 + (dz / (d || 1)) * 0.2;
      const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L;
      const ms = 1.5 / (p.mass + 0.5);
      p.vx += nx * impBase * ms; p.vz += nz * impBase * ms;
      p.vy += (0.8 + power * 0.7) * Math.min(1.4, ms);
      p.ay += (Math.random() - 0.5) * 10 * power;
      if (doTopple && p.cfg.canTopple) topple(p, nx, nz, 5 + power * 5);
      else { p.rvx += nz * 5 * power; p.rvz -= nx * 5 * power; }
      hits++;
    }
    if (!FAN.toppled) {
      const dx = FAN.x - x, dz = FAN.z - z, d = Math.hypot(dx, dz);
      const fanY = (FAN.y || 0) + 0.55;
      const fanAim = (typeof aimDotTo === 'function') ? aimDotTo(FAN.x, fanY, FAN.z) : 1;
      if (d <= range + 0.05 && fanAim >= (d < 0.3 ? 0.35 : 0.82) && !strikeBlocked(FAN.x, fanY, FAN.z)) {
        fanTopple(FAN.x - x, FAN.z - z, false);
        hits++;
      }
    }
    return hits;
  }

  /* ---------- fixed-step driver (called from the frame hook accumulator) ---------- */
  function remoteLerp(p, rt, dt) {
    const k = 1 - Math.exp(-dt * 16);
    p.x += (rt[1] - p.x) * k; p.y += (rt[2] - p.y) * k; p.z += (rt[3] - p.z) * k;
    p.rx += ((rt[4] || 0) - p.rx) * k; p.rz += ((rt[5] || 0) - p.rz) * k;
    if (rt.length > 6) {
      let dy = (rt[6] || 0) - p.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      p.yaw += dy * k;
    }
    if (rt.length > 7) p.toppled = !!rt[7];
    if (rt.length > 8) p.ay = +rt[8] || 0;
    if (p.toppled) {
      const len = Math.hypot(p.rx, p.rz);
      if (len > 0.05) { p.tx = p.rx / len * HALF_PI; p.tz = p.rz / len * HALF_PI; }
    } else { p.tx = 0; p.tz = 0; }
    p.vx = p.vy = p.vz = 0; p.rvx = p.rvz = 0;
    p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
    if (!p.heldBy) {
      const ex = rt[1] - p.x, ey = rt[2] - p.y, ez = rt[3] - p.z;
      if (ex * ex + ey * ey + ez * ez < 0.0009) {
        p.x = rt[1]; p.y = rt[2]; p.z = rt[3];
        p.rx = rt[4] || 0; p.rz = rt[5] || 0; if (rt.length > 6) p.yaw = rt[6] || 0;
        if (rt.length > 7) p.toppled = !!rt[7];
        if (p.toppled) { const len = Math.hypot(p.rx, p.rz); if (len > 0.05) { p.tx = p.rx / len * HALF_PI; p.tz = p.rz / len * HALF_PI; } }
        p.rest = true; p.needFinal = false; REMOTE_TGT.delete(p.id);
        p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
      }
    }
  }

  function stepProps(dt) {
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.broken) continue;
      if (p.hitCd > 0) p.hitCd -= dt;
      if (p.age < 1000) p.age += dt;
      if (p.held) continue;
      const rt = REMOTE_TGT.get(p.id);
      if (p.heldBy) { if (rt) remoteLerp(p, rt, dt); continue; }
      if (rt) { remoteLerp(p, rt, dt); continue; }
      if (p.rest) continue;
      stepProp(p, dt);
    }
    collidePropPairs();
    bumpLocal();
    bumpRemotes();
    fanLocal();
    fanPropHits();
    propHits();
  }

  function resetAll() {
    CARRY.id = -1; window.__carryK = 0; REMOTE_TGT.clear(); propAcc = 0; placementLog.length = 0;
    clearShards();
    // start every prop from its authored anchor again so a layout that was fixed since the last reset wins back
    for (let i = 0; i < PROPS.length; i++) { const p = PROPS[i]; p.hx = p.ax; p.hz = p.az; }
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      p.vx = p.vy = p.vz = 0; p.yaw = 0; p.ay = 0; p.rx = 0; p.rz = 0; p.rvx = 0; p.rvz = 0;
      p.toppled = false; p.tx = 0; p.tz = 0; p.tdx = 0; p.tdz = 1;
      p.held = false; p.heldBy = ''; p.owner = ''; p.thrower = '';
      p.broken = false; p.thrown = false; p.g.visible = true;
      p.rest = true; p.needFinal = false; p.hitCd = 0; p.age = 0; p.onGround = true;
      groundProp(p);   // re-validate the anchor against the current colliders and snap y onto the real surface
      p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(0, 0, 0);
    }
    fanReset();
  }

  /* ---------- per-frame hook: fixed-step physics, carry follow, fan anim, prompts, sync, round reset ---------- */
  frameHooks.push((dt) => {
    if (CARRY.dropCd > 0) CARRY.dropCd -= dt;
    updateShards(dt);
    // shared carry blend for part_05 pose evaluator: 1 while a prop is carried, 0 otherwise
    { const ck = CARRY.id >= 0 ? 1 : 0; if (window.__carryK !== ck) window.__carryK = ck; }

    // --- fixed-timestep prop simulation ---
    propAcc += dt;
    let steps = 0;
    while (propAcc >= FIXED_DT && steps < FIXED_MAX_STEPS) {
      stepProps(FIXED_DT);
      propAcc -= FIXED_DT; steps++;
    }
    if (steps >= FIXED_MAX_STEPS) propAcc = 0;
    lastPropSteps = steps;

    // --- carry follow (per-frame, smoothed, collision pull-in) ---
    if (CARRY.id >= 0) {
      const p = PROPS[CARRY.id];
      if (!p || !canInteractProps() || !p.held) releaseCarry(true);
      else {
        eyeForward(TMP);
        let dist = 0.62;
        for (let k = 0; k < 4 && dist > 0.24; k++) {
          const hx = player.x + TMP.fx * dist, hz = player.z + TMP.fz * dist;
          if (!propBlocked(hx, hz, player.y + 0.8, 0.1)) break;
          dist *= 0.72;
        }
        const tx = player.x + TMP.fx * dist, tz = player.z + TMP.fz * dist;
        const ty = Math.max(supportAt(tx, tz) + 0.09, player.y + 1.16 + TMP.fy * dist);
        const fk = 1 - Math.exp(-dt * 20);
        p.x += (tx - p.x) * fk; p.y += (ty - p.y) * fk; p.z += (tz - p.z) * fk;
        p.yaw = player.yaw + Math.PI;
        p.rx = -0.22 + TMP.fy * 0.3; p.rz = 0.08;
        p.ay = 0; p.rvx = 0; p.rvz = 0;
        p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
      }
    }

    // --- fan topple animation: detached blade cage falls, bounces and settles on its rim; the stand never moves ---
    if (FAN.toppled && FAN.cage && FAN.sim) {
      const S = FAN.sim, c = FAN.cage;
      if (!S.settled) {
        S.vy -= GRAV_P * dt;
        let tx = S.x + S.vx * dt, tz = S.z + S.vz * dt;
        if (fanCageBlocked(tx, S.z)) { S.vx *= -0.35; tx = S.x; }
        if (fanCageBlocked(tx, tz)) { S.vz *= -0.35; tz = S.z; }
        S.x = tx; S.z = tz;
        S.y += S.vy * dt;
        if (S.y <= FAN.restY) {
          S.y = FAN.restY;
          if (S.vy < -0.8) {
            S.vy = -S.vy * 0.30;
            S.vx *= 0.74; S.vz *= 0.74;
            S.wx *= 0.55; S.wy *= 0.55; S.wz *= 0.55;
            if (S.hits < 3 && typeof sfx === 'function') sfx('impact', 0.28);
            S.hits++;
          } else {
            S.vy = 0; S.onFloor = true;
            const fr = Math.exp(-dt * 2.6), wr = Math.exp(-dt * 1.9);
            S.vx *= fr; S.vz *= fr; S.wx *= wr; S.wy *= Math.exp(-dt * 2.4); S.wz *= wr;
          }
        } else S.onFloor = false;
        const wl = Math.hypot(S.wx, S.wy, S.wz);
        if (wl > 1e-4) {
          _fanQ.setFromAxisAngle(_fanV.set(S.wx / wl, S.wy / wl, S.wz / wl), wl * dt);
          c.quaternion.premultiply(_fanQ);
        }
        c.position.set(S.x, S.y, S.z);
        if (S.onFloor && Math.hypot(S.vx, S.vz) < 0.20 && wl < 1.1) {
          // settle: lay the cage on its outer rim, facing the way it came to rest
          S.settled = true;
          _fanV.set(0, 0, 1).applyQuaternion(c.quaternion);
          let hx = _fanV.x, hz = _fanV.z;
          if (Math.hypot(hx, hz) < 0.2) { hx = S.vx || FAN.dx; hz = S.vz || FAN.dz; }
          const yaw = Math.atan2(hx, hz);
          _fanQ.setFromAxisAngle(_fanV.set(0, 1, 0), yaw);
          S.tq.setFromAxisAngle(_fanV.set(0, 0, 1), FAN.dx * 0.35 + FAN.dz * 0.25);
          S.tq.premultiply(_fanQ);
          S.vx = S.vz = S.vy = 0; S.wx = S.wy = S.wz = 0;
          if (typeof sfx === 'function') sfx('land', 0.4);
        }
      } else {
        const k = 1 - Math.exp(-dt * 7);
        c.quaternion.slerp(S.tq, k);
        c.position.set(S.x, c.position.y + (FAN.restY - c.position.y) * k, S.z);
      }
    }

    // --- round reset: props back to their initial spots, fan upright ---
    if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.round) {
      const R = FIGHT.round;
      const resetNow = (R.seq !== prevSeq && (R.st === 'countdown' || R.st === 'idle')) || (R.st === 'idle' && prevRoundSt !== 'idle');
      if (resetNow) { prevSeq = R.seq; resetAll(); }
      prevRoundSt = R.st;
    }

    // --- pick-up / drop / throw prompt (only overrides when a prop is usable or carried) ---
    if (canInteractProps()) {
      let want = '';
      if (CARRY.id >= 0) want = IS_MOBILE ? 'TAP USE — DROP' : 'E — drop · G / CLICK — throw';
      else if (!promptText) {
        const p = nearestProp(GRAB_REACH, true);
        if (p) want = IS_MOBILE ? 'TAP USE — PICK UP' : 'E — pick up ' + p.kind;
        else if (fanNearPlayer()) want = '';
      }
      if (want && promptText !== want) {
        promptText = want; lastGrabPrompt = want;
        const el = $('#prompt');
        if (el) { el.innerHTML = window.__promptHTML ? window.__promptHTML(want) : want; el.classList.add('show'); }
      }
    }

    // --- throttled network snapshot of props we own (held / awake / final rest frame) ---
    syncT -= dt;
    if (syncT <= 0 && typeof mpNetActive === 'function' && mpNetActive()) {
      syncT = 0.095;
      const me = myTag();
      let u = null;
      for (let i = 0; i < PROPS.length; i++) {
        const p = PROPS[i];
        if (p.broken || p.owner !== me) continue;
        if (p.heldBy && p.heldBy !== me) continue;
        if (p.rest && !p.held && !p.needFinal) continue;
        if (!u) u = [];
        u.push([p.id, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.rx.toFixed(2), +p.rz.toFixed(2), +p.yaw.toFixed(2), p.toppled ? 1 : 0, +p.ay.toFixed(2)]);
        p.needFinal = false;
      }
      if (u && u.length) propNetSend({ t: 'prop', i: me, u });
    }
  });

  /* ---------- focused prop pickup target (part_03 gets ONE target prompt + E action for aimed props) ---------- */
  let propsFocusProp = null;
  try {
    if (window.__interact && typeof window.__interact.add === 'function') window.__interact.add({
      id: 'prop', owner: 'props',
      pos: () => {
        propsFocusProp = null;
        if (!canInteractProps() || CARRY.id >= 0) return null;
        const p = nearestProp(GRAB_REACH, true);
        if (!p || p.broken) return null;
        propsFocusProp = p;
        return [[p.x, p.y + p.hy, p.z]];
      },
      reach: 999, dot: -1.1,
      can: () => !!propsFocusProp && CARRY.id < 0 && canInteractProps(),
      prompt: () => propsFocusProp ? (IS_MOBILE ? 'TAP USE — PICK UP' : 'E — pick up ' + propsFocusProp.kind) : '',
      use: () => { const p = propsFocusProp; return p ? grab(p) : false; }
    });
  } catch (e) { }

  /* ---------- debug / test API ---------- */
  window.__props = {
    list: PROPS, FAN,
    grab: (what) => {
      if (what && typeof what === 'object') return grab(what);
      const p = (typeof what === 'number') ? propById(what) : nearestProp(GRAB_REACH, true);
      return p ? grab(p) : false;
    },
    drop: () => !!releaseCarry(true),
    throwHeld: () => throwHeld(),
    tryUse: () => tryUse(),
    strikeSweep: (x, y, z, yaw, range, power) => strikeSweep(x, y, z, yaw, range, power),
    wake: (id) => {
      const p = (typeof id === 'number') ? propById(id) : PROPS.find(q => q.id === id);
      if (!p) return false;
      wake(p); p.owner = myTag();
      return true;
    },
    breakPlate: (id) => {
      const p = propById(id);
      if (!p || p.kind !== 'plate') return false;
      return breakPlate(p, p.x, p.y + 0.03, p.z, 0, 0, 0, false);
    },
    reset: () => resetAll(),
    toppleFan: () => fanTopple(0, 1, false),
    // diagnostic: every prop's y vs the real supportAt surface, plus the visual mesh bottom gap
    check: () => PROPS.map(p => {
      const sup = supportAt(p.x, p.z);
      let boxGap = null;
      try {
        p.g.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(p.g);
        boxGap = +(b.min.y - sup).toFixed(4);
      } catch (e) { }
      return {
        id: p.id, kind: p.kind, x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3),
        support: +sup.toFixed(3), diff: +(p.y - sup).toFixed(4), boxGap: boxGap,
        elev: !!p.elev, moved: Math.hypot(p.hx - p.ax, p.hz - p.az) > 0.005,
        hx: +p.hx.toFixed(3), hz: +p.hz.toFixed(3)
      };
    }),
    relocated: () => placementLog.slice(),
    state: () => ({
      count: PROPS.length, carry: CARRY.id, moving: PROPS.filter(p => !p.broken && (!p.rest || p.held)).length,
      broken: PROPS.filter(p => p.broken).map(p => p.id),
      acc: +propAcc.toFixed(4), steps: lastPropSteps,
      fan: {
        toppled: FAN.toppled, ang: +FAN.ang.toFixed(2), colOff: FAN.col ? !!FAN.col.off : null,
        cage: FAN.sim ? { x: +FAN.sim.x.toFixed(2), y: +FAN.sim.y.toFixed(2), z: +FAN.sim.z.toFixed(2), settled: !!FAN.sim.settled } : null
      },
      props: PROPS.map(p => [p.id, p.kind, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.vx.toFixed(2), +p.vy.toFixed(2), +p.vz.toFixed(2), +p.rx.toFixed(2), +p.rz.toFixed(2), p.rest ? 1 : 0, p.held ? 1 : 0, p.toppled ? 1 : 0])
    })
  };
})();
