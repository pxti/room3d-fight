/* ================= STATIC MESH OPTIMIZATION =================
   - gives every mesh that uses an aoMap a second UV set (three r147 reads uv2 for AO)
   - merges all static world meshes that share the same material signature into one mesh
     (bakes their transform relative to worldRoot, keeps index buffers, normals and UVs)
   - skips animated / interactive / transparent objects so gameplay stays intact
*/
(() => {
  if (typeof worldRoot === 'undefined' || !worldRoot) return;
  worldRoot.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(worldRoot.matrixWorld).invert();

  // 1) uv2 for AO maps
  let uv2Count = 0;
  worldRoot.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.uv) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    if (!ms.some(m => m && m.aoMap)) return;
    if (!o.geometry.attributes.uv2) { o.geometry.setAttribute('uv2', o.geometry.attributes.uv); uv2Count++; }
  });

  // 2) subtrees that must stay separate (animated, toggled or with changing materials)
  const skipRoots = [];
  const addSkip = (o) => { if (o) skipRoots.push(o); };
  addSkip(typeof DOOR !== 'undefined' && DOOR.pivot);
  addSkip(typeof SPARE_DOOR !== 'undefined' && SPARE_DOOR.pivot);
  addSkip(typeof fanBlades !== 'undefined' && fanBlades);
  addSkip(typeof lamp !== 'undefined' && lamp);
  addSkip(typeof ledGroup !== 'undefined' && ledGroup);
  addSkip(typeof livingBeams !== 'undefined' && livingBeams);
  addSkip(typeof BOOMBOX !== 'undefined' && BOOMBOX.group);
  addSkip(typeof winBeam !== 'undefined' && winBeam);
  addSkip(window.__deskMouseProc);          // part_22 swaps in the Razer Viper GLB and hides this fallback
  addSkip(window.__deskHpProc);             // part_22 swaps in the FiiO FT1 GLB and hides this fallback
  addSkip(window.__livingPantryDoor && window.__livingPantryDoor.pivot); // white pantry leaf must swing with its pivot, never bake static
  const isSkipped = (o) => { for (let p = o; p; p = p.parent) { if (skipRoots.indexOf(p) >= 0) return true; if (p.userData && p.userData.noMerge) return true; } return false; };

  const sigOf = (m) => [
    m.type, m.color ? m.color.getHexString() : '', m.roughness, m.metalness,
    m.emissive ? m.emissive.getHexString() : '', m.emissiveIntensity,
    m.opacity, m.transparent ? 1 : 0, m.side, m.flatShading ? 1 : 0,
    m.map ? m.map.uuid : '', m.bumpMap ? m.bumpMap.uuid : '', m.bumpScale,
    m.roughnessMap ? m.roughnessMap.uuid : '', m.metalnessMap ? m.metalnessMap.uuid : '',
    m.aoMap ? m.aoMap.uuid : '', m.aoMapIntensity, m.emissiveMap ? m.emissiveMap.uuid : '',
    m.vertexColors ? 1 : 0, m.toneMapped ? 1 : 0, m.depthWrite ? 1 : 0, m.blending
  ].join('|');

  let meshesBefore = 0;
  const groups = new Map();
  worldRoot.traverse(o => {
    if (!o.isMesh) return;
    meshesBefore++;
    if (o.isInstancedMesh || o.isSkinnedMesh) return;
    if (isSkipped(o) || !o.visible) return;
    const m = o.material;
    if (!m || Array.isArray(m)) return;
    if (m.transparent || m.depthWrite === false || m.blending !== THREE.NormalBlending) return;
    if (m.toneMapped === false) return;
    const g = o.geometry;
    if (!g || !g.attributes.position || !g.attributes.normal || !g.attributes.uv) return;
    if (o.morphTargetInfluences || (g.morphAttributes && Object.keys(g.morphAttributes).length)) return;
    if (o.matrixWorld.determinant() < 0) return; // mirrored meshes would flip winding
    const sig = sigOf(m);
    let grp = groups.get(sig);
    if (!grp) { grp = { mat: m, items: [] }; groups.set(sig, grp); }
    grp.items.push(o);
  });

  const merged = [];
  const removeList = [];
  const tmpM = new THREE.Matrix4();
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3();
  let mergedSources = 0;
  for (const grp of groups.values()) {
    if (grp.items.length < 2) continue;
    let vCount = 0, iCount = 0, hasUV2 = false, hasColor = false;
    for (const o of grp.items) {
      const g = o.geometry;
      vCount += g.attributes.position.count;
      iCount += g.index ? g.index.count : g.attributes.position.count;
      if (g.attributes.uv2) hasUV2 = true;
      if (g.attributes.color) hasColor = true;
    }
    const pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3), uv = new Float32Array(vCount * 2);
    const uv2 = hasUV2 ? new Float32Array(vCount * 2) : null;
    const col = hasColor ? new Float32Array(vCount * 3) : null;
    const idx = vCount > 65535 ? new Uint32Array(iCount) : new Uint16Array(iCount);
    let vo = 0, io = 0, cast = false, recv = false;
    for (const o of grp.items) {
      const g = o.geometry;
      tmpM.multiplyMatrices(invRoot, o.matrixWorld);
      nm.getNormalMatrix(tmpM);
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, U2 = g.attributes.uv2, C = g.attributes.color;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(tmpM);
        pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        nor[(vo + i) * 3] = v.x; nor[(vo + i) * 3 + 1] = v.y; nor[(vo + i) * 3 + 2] = v.z;
        uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i);
        if (uv2) {
          if (U2) { uv2[(vo + i) * 2] = U2.getX(i); uv2[(vo + i) * 2 + 1] = U2.getY(i); }
          else { uv2[(vo + i) * 2] = U.getX(i); uv2[(vo + i) * 2 + 1] = U.getY(i); }
        }
        if (col) {
          if (C) { col[(vo + i) * 3] = C.getX(i); col[(vo + i) * 3 + 1] = C.getY(i); col[(vo + i) * 3 + 2] = C.getZ(i); }
          else { col[(vo + i) * 3] = 1; col[(vo + i) * 3 + 1] = 1; col[(vo + i) * 3 + 2] = 1; }
        }
      }
      if (g.index) { for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo; io += g.index.count; }
      else { for (let i = 0; i < P.count; i++) idx[io + i] = vo + i; io += P.count; }
      vo += P.count;
      if (o.castShadow) cast = true;
      if (o.receiveShadow) recv = true;
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    mg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    mg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (uv2) mg.setAttribute('uv2', new THREE.BufferAttribute(uv2, 2));
    if (col) mg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    mg.setIndex(new THREE.BufferAttribute(idx, 1));
    mg.computeBoundingSphere(); mg.computeBoundingBox();
    const mm = new THREE.Mesh(mg, grp.mat);
    mm.castShadow = cast; mm.receiveShadow = recv;
    mm.matrixAutoUpdate = false;
    mm.name = 'merged';
    merged.push(mm);
    mergedSources += grp.items.length;
    for (const o of grp.items) removeList.push(o);
  }
  for (const o of removeList) { if (o.parent) o.parent.remove(o); }
  for (const mm of merged) worldRoot.add(mm);

  // 3) stats
  let meshesAfter = 0;
  const matsAfter = new Set();
  worldRoot.traverse(o => { if (o.isMesh) { meshesAfter++; if (o.material) matsAfter.add(o.material.uuid); } });
  window.__opt = {
    meshesBefore, meshesAfter, mergedSources, mergedMeshes: merged.length,
    uv2Count, materialsAfter: matsAfter.size
  };
})();
