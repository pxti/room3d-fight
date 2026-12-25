/* ================= HIGH-DETAIL BLENDER PROP MODELS (part_22) =================
   Loads the converted roommodels GLBs that build.py inlines as window.__MODEL_GLB_B64:
     revolver     golden revolver (barrel +X, up +Y, 6 clips incl. Fire_Cycle)
     headphones   FiiO FT1 wooden-cup headphones (X = left/right, Y up, Z front-back, ear cups at y 0)
     mouse        Razer Viper V2 Pro (X width, Y up, Z length, buttons at +Z)
     crane / crane_empty   Crane Zero bottle with / without the liquid mesh (base at y 0, h 0.241 m)
   Each model is parsed once during the loader prewarm, cached as a prototype and handed out as clones that share
   geometry + materials. The procedural visuals built by parts 02/05/06/13/14 stay hidden underneath as fallback, so a
   missing or broken GLB never breaks the game.
     public API: window.__models22 = { ready (bool), loadAll(), isReady(name), get(name), clone(name), onReady(name, fn), state() }
   Integration points (this part runs after all earlier parts, same closure scope):
     - part_06 golden revolver: window.__weaponGunModel22() is used by makeWeapon('gun') for the first-person view model,
       the third-person body/remote hand and the world pickup (ring / glow / label untouched); muzzle FX use the 'MuzzleTip'
       marker node; window.__gunFire22(vm) plays the Fire_Cycle clip on the held view model.
     - part_05 headphones accessory: part_05 calls chHeadphonesAttachAll() through its applyCharacterLook hook.
     - part_02 desk: FiiO FT1 replaces the desk headphones, Viper replaces the procedural mouse (both in worldRoot).
     - part_13 energy drinks: Crane full bottle replaces the cans; after drinking the empty bottle stays until the round resets.
     - part_14 bottle props: every kind === 'bottle' prop swaps its visual for the Crane bottle (height-normalised to cfg.h). */
const MODELS22 = (() => {
  const NAMES = ['revolver', 'headphones', 'mouse', 'crane', 'crane_empty', 'koteltancos'];
  const S = {};                    // name -> { proto, size, center, tris, meshes, nodes, clips }
  const waiters = [];
  let loaded = false, loading = null;
  const api = { ready: false };

  function decodeB64(b64) {
    const bin = atob(b64), n = bin.length, u8 = new Uint8Array(n);
    for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    return u8.buffer;
  }
  function parseOne(name, buf) {
    return new Promise((resolve, reject) => {
      if (typeof THREE.GLTFLoader !== 'function') { reject(new Error('THREE.GLTFLoader missing')); return; }
      new THREE.GLTFLoader().parse(buf, '', gltf => resolve(gltf), err => reject(err || new Error('GLB parse failed')));
    });
  }
  function glbBufFor(name, b64) {
    const assets = (typeof window !== 'undefined' && window.__GLB_ASSETS && window.__GLB_ASSETS.models) || null;
    const url = assets && assets[name];
    if (url && typeof fetch === 'function') {
      return fetch(url).then(r => { if (!r.ok) throw new Error('GLB fetch ' + r.status + ' ' + url); return r.arrayBuffer(); })
        .catch(e => { if (b64) { console.warn('[models22] ' + name + ' external GLB failed, using embedded', e); return decodeB64(b64); } throw e; });
    }
    return Promise.resolve(b64 ? decodeB64(b64) : null);
  }

  /* Crane bottle: Blender exports the PET shell as a transmission material and the liquid as a milky base colour.
     Swap both for cheap game-safe materials (clear alpha glass, deep raspberry liquid) and keep the label map. */
  function tuneCrane(root) {
    const cache = new Map();
    root.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const src = o.material, nm = src.name || '';
      let m = cache.get(src);
      if (m === undefined) {
        m = null;
        if (nm === 'PET_Clear') {
          m = new THREE.MeshPhysicalMaterial({ color: 0xd6ecf3, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.24, depthWrite: false, envMapIntensity: 1.15 });
        } else if (nm === 'Liquid_Raspberry') {
          m = new THREE.MeshStandardMaterial({ color: 0xad1026, roughness: 0.22, metalness: 0, envMapIntensity: 0.85 });
        } else if (nm === 'Label_CraneZero') {
          m = new THREE.MeshStandardMaterial({ map: src.map || null, color: 0xffffff, roughness: 0.44, metalness: 0, envMapIntensity: 0.65 });
          if (m.map) m.map.encoding = THREE.sRGBEncoding;
        }
        if (m) m.name = nm;
        cache.set(src, m);
      }
      if (m) o.material = m;
    });
  }

  async function loadOne(name, b64) {
    const buf = await glbBufFor(name, b64);
    if (!buf) throw new Error('GLB missing');
    const gltf = await parseOne(name, buf);
    const proto = gltf.scene || (gltf.scenes && gltf.scenes[0]);
    if (!proto) throw new Error('no scene in gltf');
    proto.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(proto);
    const size = new THREE.Vector3(), center = new THREE.Vector3();
    box.getSize(size); box.getCenter(center);
    let tris = 0, meshes = 0; const nodes = [];
    proto.traverse(o => {
      if (o.isMesh) {
        meshes++;
        const g = o.geometry;
        tris += (g && g.index) ? g.index.count / 3 : (g && g.attributes.position ? g.attributes.position.count / 3 : 0);
      }
      if (o !== proto && o.name) nodes.push(o.name);
    });
    if (name === 'crane' || name === 'crane_empty') tuneCrane(proto);
    if (name === 'revolver') {
      /* gold/ebony PBR check: bright reflective gold, soft wood-grain ebony grip, sRGB texture decode */
      proto.traverse(o => {
        if (!o.isMesh || !o.material) return;
        const m = o.material, nm = m.name || '';
        const ebony = /Ebony/i.test(nm);
        m.envMapIntensity = ebony ? 0.55 : 1.20;
        if (m.map) { m.map.encoding = THREE.sRGBEncoding; m.map.needsUpdate = true; }
        if (ebony) m.roughness = Math.max(m.roughness || 0.45, 0.46);
        else if (/Gold_Bright|Polished/i.test(nm)) m.roughness = 0.15;
        m.needsUpdate = true;
      });
    }
    const maxAniso = (typeof renderer !== 'undefined' && renderer.capabilities) ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1;
    proto.traverse(o => {
      if (o.isMesh && o.material && o.material.map) { o.material.map.anisotropy = maxAniso; o.material.needsUpdate = true; }
    });
    S[name] = { proto, size, center, box, tris: Math.round(tris), meshes, nodes, clips: gltf.animations || [] };
  }

  async function loadAll() {
    if (loaded) return api;
    if (loading) return loading;
    loading = (async () => {
      const src = (typeof window !== 'undefined' && window.__MODEL_GLB_B64) || null;
      const assets = (typeof window !== 'undefined' && window.__GLB_ASSETS && window.__GLB_ASSETS.models) || null;
      if (src || assets) {
        // fetch+parse in parallel: external GLBs download overlapped instead of sequential base64 decodes
        await Promise.all(NAMES.map(async (name) => {
          const b64 = src ? src[name] : null;
          if (!b64 && !(assets && assets[name])) return;
          try { await loadOne(name, b64); } catch (e) { console.warn('[models22] ' + name + ' failed — procedural fallback stays', e); }
        }));
      }
      loaded = true;
      api.ready = true;
      /* notify waiters for models that actually loaded (each waiter fires once per matching ready model) */
      for (let i = 0; i < waiters.length; i++) {
        const w = waiters[i];
        if (w.name === '*' || S[w.name]) { try { w.fn(w.name); } catch (e) { console.warn('[models22] onReady', e); } }
      }
      waiters.length = 0;
      return api;
    })();
    return loading;
  }

  /* clones share geometry + materials; shadows on for opaque parts, off for the transparent PET shell */
  function clone(name) {
    const st = S[name]; if (!st) return null;
    const g = st.proto.clone(true);
    g.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      o.castShadow = !(m && m.transparent);
      o.receiveShadow = true;
    });
    return g;
  }

  api.loadAll = loadAll;
  api.isReady = (name) => !!S[name];
  api.get = (name) => S[name] || null;
  api.clone = clone;
  api.names = NAMES;
  api.onReady = (name, fn) => {
    if (typeof fn !== 'function') return;
    if (name === '*' ? loaded : !!S[name]) { try { fn(name); } catch (e) { console.warn('[models22] onReady', e); } }
    else if (!loaded) waiters.push({ name, fn });
  };
  api.state = () => ({
    ready: api.ready,
    models: Object.keys(S).map(k => ({
      name: k, tris: S[k].tris, meshes: S[k].meshes,
      size: S[k].size.toArray().map(v => +v.toFixed(3)), center: S[k].center.toArray().map(v => +v.toFixed(3)),
      nodes: S[k].nodes.length, clips: S[k].clips.map(c => c.name + ':' + c.duration.toFixed(2))
    }))
  });
  window.__models22 = api;
  return api;
})();

/* =====================================================================================
   1. GOLDEN REVOLVER (part_06 'gun' weapon)
   GLB axes: muzzle +X, up +Y, width Z. The procedural gun's local frame is barrel +Y, top +Z, grip -Z, so the model
   sits in an orient group (basis columns: X->+Y, Y->+Z, Z->+X) scaled 1.8x. The grip (ebony mesh glb bounds
   x -0.080..-0.020, y -0.122..-0.0265 -> midpoint -0.050, -0.0743) is centred exactly on the model origin
   (oy = 0.090, oz = 0.134), so the handle sits in the palm in first/third person and the revolver spins around
   its grip on the ground. MuzzleTip marks the barrel crown for tracer/flash spawn. */
const M22_GUN = { S: 1.8, oy: 0.090, oz: 0.134, mx: 0.201, myTop: 0.0125 };
let gunTpl22 = null;
function buildGunTpl22() {
  const st = MODELS22.get('revolver'); if (!st) return null;
  const root = new THREE.Group(); root.name = 'GunModel22';
  const orient = new THREE.Group(); orient.name = 'GunOrient22';
  orient.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
  orient.scale.setScalar(M22_GUN.S);
  orient.position.set(0, M22_GUN.oy, M22_GUN.oz);
  const inner = st.proto.clone(true);
  inner.position.set(0, 0, 0); inner.rotation.set(0, 0, 0); inner.scale.set(1, 1, 1);
  inner.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  orient.add(inner); root.add(orient);
  const mz = new THREE.Object3D(); mz.name = 'MuzzleTip';
  mz.position.set(0, M22_GUN.mx * M22_GUN.S + M22_GUN.oy + 0.004, M22_GUN.myTop * M22_GUN.S + M22_GUN.oz);
  root.add(mz);
  return root;
}
/* per-viewmodel-clone mixer cache so firing plays the Fire_Cycle clip (hammer cock/drop + trigger + cylinder advance) */
const gunMix22 = new Map(), gunAnim22 = [];
window.__gunFire22 = function (vm) {
  if (!vm || typeof vm.getObjectByName !== 'function' || !vm.getObjectByName('Cylinder')) return;
  const st = MODELS22.get('revolver'); if (!st || !st.clips || !st.clips.length) return;
  let rec = gunMix22.get(vm);
  if (!rec) {
    const clip = st.clips.find(c => c.name === 'Fire_Cycle') || st.clips[0];
    const mixer = new THREE.AnimationMixer(vm);
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true;
    rec = { mixer, action }; gunMix22.set(vm, rec);
  }
  rec.action.reset(); rec.action.timeScale = 1.8; rec.action.play();
  if (gunAnim22.indexOf(rec) < 0) gunAnim22.push(rec);
};
frameHooks.push((dt) => {
  for (let i = gunAnim22.length - 1; i >= 0; i--) {
    const r = gunAnim22[i];
    r.mixer.update(dt);
    if (!r.action.isRunning()) gunAnim22.splice(i, 1);
  }
});

/* =====================================================================================
   2. DESK PROPS (part_02 bedroom desk): FiiO FT1 headphones + Razer Viper mouse
   Unscaled worldRoot coordinates (worldRoot is scaled x1.25): desk top TY = 0.768, desk mat top ~TY + 0.0065. */
const M22_DESK = { TY: 0.768, matTop: 0.0065 };
let deskHp22 = null, deskMouse22 = null;
function attachDeskHeadphones22() {
  if (deskHp22 || typeof worldRoot === 'undefined' || !worldRoot) return;
  const m = MODELS22.clone('headphones'); if (!m) return;
  if (window.__deskHpProc) window.__deskHpProc.visible = false;
  const s = 0.95;
  m.scale.setScalar(s);
  m.position.set(0.315, M22_DESK.TY + M22_DESK.matTop + 0.051 * s, 1.40);
  m.rotation.y = 0.5;
  worldRoot.add(m); deskHp22 = m;
}
function attachDeskMouse22() {
  if (deskMouse22 || typeof worldRoot === 'undefined' || !worldRoot) return;
  const m = MODELS22.clone('mouse'); if (!m) return;
  if (window.__deskMouseProc) window.__deskMouseProc.visible = false;
  const s = 0.95;
  m.scale.setScalar(s);
  m.position.set(-0.185, M22_DESK.TY + 0.004 + 0.001 * s, 1.42); // on the mouse pad (top ~TY + 0.004), clear of the desk remote at x -0.27
  m.rotation.y = 0.12;                                            // GLB length already runs along Z, buttons (+Z) point to the wall like a real mouse
  worldRoot.add(m); deskMouse22 = m;
}

/* =====================================================================================
   3. CRANE ZERO BOTTLE: part_13 energy drinks (full -> empty after drinking, refilled on round reset) */
function setDrink22(d, name) {
  if (!d || !d.g) return false;
  const g = d.g, ud = g.userData;
  if (ud.m22) { g.remove(ud.m22); ud.m22 = null; }
  if (!ud.m22Proc) ud.m22Proc = g.children.slice();
  if (name && MODELS22.isReady(name)) {
    const m = MODELS22.clone(name);
    if (m) {
      for (const c of ud.m22Proc) c.visible = false;
      m.traverse(o => { if (o.isMesh) o.castShadow = false; });
      g.add(m); ud.m22 = m;
      return true;
    }
  }
  for (const c of ud.m22Proc) c.visible = true;
  return false;
}
function swapDrinks22() {
  if (typeof HG_DRINKS === 'undefined' || !HG_DRINKS) return;
  for (let i = 0; i < HG_DRINKS.length; i++) {
    const d = HG_DRINKS[i]; if (!d || !d.g) continue;
    if (!d.g.userData.m22Proc) d.g.userData.m22Proc = d.g.children.slice();
    setDrink22(d, MODELS22.isReady('crane') ? 'crane' : null);
  }
}
window.__drinkSwap22 = function (d, full) {
  if (full) {
    setDrink22(d, MODELS22.isReady('crane') ? 'crane' : null);
    if (d && d.g) d.g.visible = true;
    return true;
  }
  if (MODELS22.isReady('crane_empty') && setDrink22(d, 'crane_empty')) return true;
  setDrink22(d, MODELS22.isReady('crane') ? 'crane' : null);
  return false;            // no empty variant -> caller hides the group as before
};

/* =====================================================================================
   4. CRANE ZERO BOTTLE: part_14 smashable/thrown 'bottle' props (visual root = p.g, origin at prop base, height cfg.h) */
function swapBottleProps22() {
  const list = (typeof window !== 'undefined' && window.__props && window.__props.list) || null;
  if (!list || !MODELS22.isReady('crane')) return;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || p.kind !== 'bottle' || !p.g || p.g.userData.m22) continue;
    const m = MODELS22.clone('crane'); if (!m) continue;
    const s = ((p.cfg && p.cfg.h) || 0.26) / 0.241;
    m.scale.setScalar(s);
    p.g.userData.m22Proc = p.g.children.slice();
    for (const c of p.g.userData.m22Proc) c.visible = false;
    p.g.add(m); p.g.userData.m22 = m;
  }
}

/* swap everything in once the GLBs are parsed (called from the prewarm run + safe to call again from debug) */
function applyModels22() {
  if (!gunTpl22) gunTpl22 = buildGunTpl22();
  if (gunTpl22) window.__weaponGunModel22 = function () { return gunTpl22.clone(true); };
  if (typeof chHeadphonesAttachAll === 'function') chHeadphonesAttachAll();
  attachDeskHeadphones22();
  attachDeskMouse22();
  swapDrinks22();
  swapBottleProps22();
}
window.__models22Apply = applyModels22;

/* ---------- prewarm task: parse + decode inlined GLBs during the loader, compile their materials with a warm render ---------- */
(function registerModels22Prewarm() {
  if (typeof window === 'undefined') return;
  const tmp = { g: null };
  (window.__prewarm = window.__prewarm || []).push({
    lazy: true, lazyPrio: 8,
    run: async function () {
      await MODELS22.loadAll();
      applyModels22();
      if (typeof window.__bootPause === 'function') await window.__bootPause();
    },
    show: function () {
      if (tmp.g) return;
      camera.updateMatrixWorld(true);
      const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      const bx = camera.position.x + fwd.x * 1.25, by = camera.position.y - 0.15, bz = camera.position.z + fwd.z * 1.25;
      const g = new THREE.Group(); g.name = '__prewarmModels22';
      const layout = [['revolver', 0.55, -1.15, 0.00], ['headphones', 0.62, -0.40, 0.02], ['mouse', 1.5, 0.30, 0.04], ['crane', 0.55, 0.95, 0.00], ['crane_empty', 0.55, 1.55, 0.00], ['koteltancos', 0.32, 2.20, 0.00]];
      for (let i = 0; i < layout.length; i++) {
        const [n, s, off, dy] = layout[i];
        const m = MODELS22.clone(n); if (!m) continue;
        m.scale.setScalar(s);
        m.position.set(bx + right.x * off * 0.34, by + dy + (n === 'crane_empty' ? -0.02 : 0), bz + right.z * off * 0.34);
        m.rotation.y = 0.5 - i * 0.32;
        g.add(m);
      }
      const vm = window.__weaponGunModel22 ? window.__weaponGunModel22() : null;
      if (vm) { vm.scale.setScalar(0.9); vm.rotation.set(-0.04, 0, 0); g.userData.vm = vm; wpnHand.add(vm); }
      scene.add(g); tmp.g = g;
    },
    hide: function () {
      if (!tmp.g) return;
      if (tmp.g.userData.vm) wpnHand.remove(tmp.g.userData.vm);
      scene.remove(tmp.g); tmp.g = null;
    }
  });
})();
