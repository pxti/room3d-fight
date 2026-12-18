/* PART 31 — COAL MINE BAILOUT: 90% loss offer, 2 minute mining shift, 30% refund of last 10 minutes losses */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const CS = W.__casino.CS, M = W.__casino.M;
  const MX = 0, MZ = -800;
  const fmt = (n) => '$' + Math.round(n).toLocaleString();
  const MINE_DUR = 120000, MINE_REFUND = 0.30;
  CS.mine = { active: false, end: 0, dur: MINE_DUR, coal: 0, hits: 0, swing: 0, saved: null };
  CS.mineG = null;

  /* ---------------- overlay DOM ---------------- */
  let ov = null;
  function mineOverlay() {
    if (ov) return ov;
    ov = document.createElement('div'); ov.id = 'cas-mine';
    ov.innerHTML = '<div class="cm-top"><div class="cm-lbl">COAL MINE SHIFT</div><div class="cm-time" id="cas-mine-time">2:00</div><div class="cm-lbl">COAL COLLECTED: <b id="cas-mine-coal" style="color:#fff">0</b></div></div>' +
      '<div class="cm-bar"><div class="cm-prog"><i id="cas-mine-bar"></i></div><button class="cm-btn" id="cas-mine-go">⛏ MINE!</button><div class="cm-hint">CLICK THE BUTTON OR PRESS E / SPACE TO SWING THE PICKAXE. FINISH THE SHIFT TO GET YOUR REFUND.</div></div>';
    document.body.appendChild(ov);
    const go = $c('cas-mine-go');
    go.addEventListener('click', (e) => { e.preventDefault(); casDig(); });
    return ov;
  }

  /* ---------------- mine 3D ---------------- */
  function cmat(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.95, metalness: 0.05, flatShading: true }, o || {})); }
  function buildMine() {
    if (CS.mineBuilt) return; CS.mineBuilt = true;
    const g = new THREE.Group(); g.position.set(MX, 0, MZ); g.visible = false; scene.add(g); CS.mineG = g;
    const rock = cmat(0x2a2622), rock2 = cmat(0x1e1b18), dirt = cmat(0x3a2c20), coal = cmat(0x0b0b0e, { roughness: 0.35, metalness: 0.35, emissive: 0x000000 });
    // floor + walls + ceiling
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), dirt); fl.rotation.x = -Math.PI / 2; g.add(fl);
    function wall(w, h, d, m, x, y, z) { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y, z); g.add(me); return me; }
    wall(16, 6, 0.5, rock, 0, 3, -5.4); wall(16, 6, 0.5, rock2, 0, 3, 5.4);
    wall(0.5, 6, 12, rock2, -7.4, 3, 0); wall(0.5, 6, 12, rock2, 7.4, 3, 0);
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), rock2); ce.rotation.x = Math.PI / 2; ce.position.y = 5.2; g.add(ce);
    // jagged rocks + coal chunks
    const rng = (() => { let s = 12345; return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return ((s >>> 8) & 0xffffff) / 0x1000000; }; })();
    const rockGeo = new THREE.DodecahedronGeometry(0.6, 0);
    function chunk(m, x, y, z, sc) { const me = new THREE.Mesh(rockGeo, m); me.position.set(x, y, z); me.scale.set(sc * (0.8 + rng() * 0.6), sc * (0.7 + rng() * 0.6), sc * (0.7 + rng() * 0.5)); me.rotation.set(rng() * 3, rng() * 3, rng() * 3); g.add(me); return me; }
    for (let i = 0; i < 46; i++) { const side = i % 4; let x, z; if (side === 0) { x = -7 + rng() * 14; z = -5.0 + rng() * 0.6; } else if (side === 1) { x = -7 + rng() * 14; z = 5.0 - rng() * 0.5; } else if (side === 2) { x = -7.1 + rng() * 0.5; z = -5 + rng() * 10; } else { x = 7.1 - rng() * 0.5; z = -5 + rng() * 10; }
      chunk(rng() < 0.35 ? coal : (rng() < 0.5 ? rock : rock2), x, 0.3 + rng() * 4.6, z, 0.6 + rng() * 1.1); }
    // coal face at the back (north): big pile + shiny chunks the player digs at
    for (let i = 0; i < 16; i++) chunk(i % 3 === 0 ? coal : rock, -4.5 + rng() * 9, 0.3 + rng() * 2.6, -4.4 + rng() * 0.9, 0.8 + rng() * 1.0);
    for (let i = 0; i < 7; i++) chunk(coal, -1.8 + i * 0.6, 0.45 + rng() * 1.2, -3.7 - rng() * 0.3, 0.55 + rng() * 0.4);
    // rails + sleepers
    for (const sx of [-0.42, 0.42]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 11), cmat(0x6a6a72, { metalness: 0.8, roughness: 0.35 })); r.position.set(sx, 0.08, 0.2); g.add(r); }
    for (let i = 0; i < 16; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.16), cmat(0x3a2416)); s.position.set(0, 0.05, -5 + i * 0.72); g.add(s); }
    // mine cart
    const cart = new THREE.Group(); cart.position.set(2.4, 0, -2.6); g.add(cart);
    const cb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.8), cmat(0x4a4a52, { metalness: 0.7, roughness: 0.4 })); cb.position.y = 0.65; cart.add(cb);
    for (const sx of [-0.38, 0.38]) for (const sz of [-0.28, 0.28]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12), cmat(0x1a1a1e)); wh.rotation.z = Math.PI / 2; wh.position.set(sx, 0.16, sz); cart.add(wh); }
    for (let i = 0; i < 6; i++) chunk(coal, 2.15 + (i % 3) * 0.25, 1.05 + (i > 2 ? 0.14 : 0), -2.75 + ((i * 7) % 3) * 0.1, 0.3);
    // support posts
    for (const px of [-2.6, 2.6]) { for (const pz of [-1.8, 1.8]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 5, 0.22), cmat(0x4a3018)); p.position.set(px, 2.5, pz); g.add(p); } const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 4.2), cmat(0x4a3018)); beam.position.set(px, 4.5, 0); g.add(beam); }
    // lantern
    CS.mineLight = new THREE.PointLight(0xffb45c, 1.5, 16); CS.mineLight.position.set(0, 2.6, -0.5); g.add(CS.mineLight);
    g.add(new THREE.HemisphereLight(0x5a4632, 0x080808, 0.35));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffd28a, toneMapped: false })); lamp.position.set(0, 3.1, -2.2); g.add(lamp);
    // pickaxe (first-person prop attached to camera)
    const pick = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.72), cmat(0x6a4422)); pick.add(handle);
    const ph = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.075, 0.07), cmat(0x8a8a94, { metalness: 0.85, roughness: 0.3, flatShading: false })); ph.position.set(0, 0.05, -0.36); ph.rotation.z = 0.12; pick.add(ph);
    const phtip1 = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), cmat(0x9a9aa6, { metalness: 0.85, roughness: 0.3 })); phtip1.position.set(-0.3, 0.035, -0.36); phtip1.rotation.z = Math.PI / 2 - 0.35; pick.add(phtip1);
    pick.position.set(0.3, -0.36, -0.62); pick.rotation.set(0.5, -0.35, 0.25); pick.visible = false; camera.add(pick); CS.pick = pick;
  }

  /* ---------------- offer ---------------- */
  function casCheckBailout() {
    if (CS.offerArmed || CS.inMine || !CS.inCasino) return;
    if (!M.peak || M.peak <= 0) return;
    if (M.money > M.peak * 0.10) return;
    const loss = CS.casRecentLoss();
    if (loss <= 0) return;
    CS.offerArmed = true;
    setTimeout(() => { if (CS.inMine) return; casOfferMine(loss); }, 850);
  }
  function casOfferMine(loss) {
    const refund = Math.floor((loss || CS.casRecentLoss()) * MINE_REFUND);
    const card = CS.casOpenModal(
      '<div class="cas-head"><h3 class="cas-title">⛏ COAL MINE OFFER</h3><button class="cas-x" id="cas-x">✕</button></div>' +
      '<div style="text-align:center;font-size:15px;line-height:1.55;padding:6px 4px">You lost almost all your money.<br>Work a <b style="color:#fff">2 minute</b> shift in the coal mine.<br>In return, you get back <b style="color:#d8d8d8">30% of what you lost in the last 10 minutes</b>.</div>' +
      '<div class="cas-bal"><span>LOST IN THE LAST 10 MINUTES</span><b>' + fmt(loss || CS.casRecentLoss()) + '</b></div>' +
      '<div class="cas-bal"><span>YOUR REFUND AFTER THE SHIFT</span><b style="color:#fff">' + fmt(refund) + '</b></div>' +
      '<div class="cas-row center" style="margin-top:12px"><button class="cas-btn" id="cas-mine-accept">⛏ GO MINING</button><button class="cas-btn ghost" id="cas-mine-no">NOT NOW</button></div>' +
      '<div class="cas-note">You stay in the mine for the full 2 minutes. The refund is paid when the shift ends.</div>');
    $c('cas-mine-accept').onclick = () => { CS.casSfx('dig', 1); casStartMine(); };
    $c('cas-mine-no').onclick = () => { CS.casCloseModal(); };
  }

  /* ---------------- mine flow ---------------- */
  function casStartMine() {
    if (CS.inMine) return;
    if (CS.modal) CS.casCloseModal();
    buildMine(); mineOverlay();
    CS.mine.active = true; CS.mine.end = Date.now() + MINE_DUR; CS.mine.dur = MINE_DUR; CS.mine.coal = 0; CS.mine.hits = 0; CS.mine.swing = 0;
    CS.inMine = true;
    CS.mine.saved = { x: player.x, z: player.z, yaw: player.yaw || 0, pitch: player.pitch || 0 };
    CS.stage.visible = false; CS.mineG.visible = true; worldRoot.visible = false;
    scene.background = new THREE.Color(0x020203); scene.fog = new THREE.FogExp2(0x060504, 0.055); camera.far = 70; camera.updateProjectionMatrix();
    player.x = 0; player.z = MZ + 2.6; player.y = 0; player.yaw = 0; player.pitch = 0.05;
    if (player.vx != null) { player.vx = 0; player.vz = 0; }
    CS.pick.visible = true;
    document.body.classList.add('cas-mine-on');
    try { if (typeof CS.casAmbStop === 'function') CS.casAmbStop(); } catch (e) { }
    CS.casReleaseCursor();
    $c('cas-mine-time').textContent = '2:00'; $c('cas-mine-coal').textContent = '0'; $c('cas-mine-bar').style.width = '0%';
    try { CS.casSfx('dig', 1); } catch (e) { }
  }
  function casDig() {
    const mn = CS.mine; if (!CS.inMine || !mn.active) return;
    if (Date.now() >= mn.end) { casFinishMine(); return; }
    mn.hits++; mn.coal++; mn.swing = 1;
    try { CS.casSfx('clink', 0.9); CS.casSfx('dig', 0.65); CS.casCoinBurst(3, false); } catch (e) { }
    if (CS.mineG) CS.mineG.userData.rockShake = 0.22;
    const c = $c('cas-mine-coal'); if (c) c.textContent = String(mn.coal);
    if (CS.pick) CS.pick.position.z = -0.52;
  }
  function casFinishMine() {
    const mn = CS.mine; if (!CS.inMine) return;
    mn.active = false;
    const loss = CS.casRecentLoss();
    const refund = Math.floor(loss * MINE_REFUND);
    if (refund > 0) CS.casAddMoney(refund, { silent: true });
    CS.inMine = false;
    document.body.classList.remove('cas-mine-on');
    if (CS.pick) CS.pick.visible = false;
    if (CS.mineG) CS.mineG.visible = false;
    // back to the casino
    CS.inCasino = true; CS.stage.visible = true; worldRoot.visible = false;
    if (CS.env) { const e = CS.env; scene.background = e.bg; } // keep casino colors below
    scene.background = new THREE.Color(0x07030f); scene.fog = new THREE.FogExp2(0x0c0518, 0.0155); camera.far = 140; camera.updateProjectionMatrix();
    const s = mn.saved; if (s) { player.x = s.x; player.z = s.z; player.yaw = s.yaw; player.pitch = s.pitch; }
    if (player.vx != null) { player.vx = 0; player.vz = 0; }
    try { CS.casFlash('#ffcf4a'); CS.casCoinBurst(refund > 2000 ? 70 : 36, true); CS.casBanner('SHIFT COMPLETE!', '+' + fmt(refund) + ' REFUND', refund > 2000 ? 'jackpot' : ''); CS.casSfx('refund'); CS.casSfx('coin'); } catch (e) { }
    try { if (typeof CS.casAmbStart === 'function') CS.casAmbStart(); } catch (e) { }
    CS.casHud();
    const card = CS.casOpenModal(
      '<div class="cas-head"><h3 class="cas-title">⛏ SHIFT COMPLETE</h3><button class="cas-x" id="cas-x">✕</button></div>' +
      '<div style="text-align:center;font-size:15px;line-height:1.6;padding:6px 4px">You mined <b style="color:#fff">' + mn.coal + '</b> coal in 2 minutes.<br>Jazzy pays your refund:</div>' +
      '<div class="cas-bal"><span>30% OF YOUR LAST 10 MINUTE LOSSES (' + fmt(loss) + ')</span><b style="color:#fff;font-size:22px">+' + fmt(refund) + '</b></div>' +
      '<div class="cas-row center" style="margin-top:12px"><button class="cas-btn" id="cas-mine-back">BACK TO THE LUCKY ROOM</button></div>');
    $c('cas-mine-back').onclick = () => CS.casCloseModal();
    CS.casReleaseCursor();
  }

  /* ---------------- input + frame ---------------- */
  W.addEventListener('keydown', (e) => {
    if (CS.modal && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); CS.casCloseModal(); return; }
    if (CS.inMine && !CS.modal && (e.code === 'KeyE' || e.code === 'Space')) { e.preventDefault(); e.stopImmediatePropagation(); casDig(); return; }
    if (CS.inCasino && !CS.inMine && e.code === 'KeyE' && !CS.modal) {
      const tag = (e.target && e.target.tagName) || ''; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault(); e.stopImmediatePropagation(); doUse();
    }
  }, true);
  ov = null;
  if (document.readyState !== 'loading') mineOverlay(); else W.addEventListener('DOMContentLoaded', mineOverlay);

  let mineT = 0;
  frameHooks.push(function (dt) {
    const mn = CS.mine;
    if (CS.inMine && mn.active) {
      for (const k in keys) keys[k] = false;
      player.x = 0; player.z = MZ + 2.6; if (player.vx != null) { player.vx = 0; player.vz = 0; }
      const now = Date.now(), left = Math.max(0, mn.end - now);
      const s = Math.ceil(left / 1000), mm = Math.floor(s / 60), ss = s % 60;
      const tEl = $c('cas-mine-time'); if (tEl) { const txt = mm + ':' + (ss < 10 ? '0' : '') + ss; tEl.textContent = txt; tEl.style.color = left < 10000 ? '#b8b8b8' : '#ffffff'; }
      const bEl = $c('cas-mine-bar'); if (bEl) bEl.style.width = Math.min(100, (1 - left / mn.dur) * 100) + '%';
      mineT += dt;
      // pickaxe swing + rock shake
      if (CS.pick) {
        if (mn.swing > 0) { mn.swing = Math.max(0, mn.swing - dt * 4.5); const k = Math.sin((1 - mn.swing) * Math.PI); CS.pick.rotation.x = 0.5 - k * 1.15; CS.pick.rotation.z = 0.25 + k * 0.25; CS.pick.position.z = -0.62 - k * 0.22; }
        else { CS.pick.rotation.x = 0.5 + Math.sin(mineT * 1.7) * 0.045; CS.pick.rotation.z = 0.25 + Math.sin(mineT * 1.3) * 0.03; CS.pick.position.z = -0.62; }
      }
      if (CS.mineG) {
        let sh = CS.mineG.userData.rockShake || 0;
        if (sh > 0) { sh = Math.max(0, sh - dt); CS.mineG.userData.rockShake = sh; CS.mineG.position.x = MX + Math.sin(mineT * 70) * 0.04 * sh; }
        else CS.mineG.position.x = MX;
        if (CS.mineLight) CS.mineLight.intensity = 1.45 + Math.sin(mineT * 9) * 0.12 + (sh > 0 ? 0.5 : 0);
      }
      if (now >= mn.end) casFinishMine();
    }
  });

  CS.casCheckBailout = casCheckBailout; CS.casOfferMine = casOfferMine; CS.casStartMine = casStartMine; CS.casDig = casDig; CS.casFinishMine = casFinishMine;
  W.__casino.mine = { offer: casOfferMine, start: casStartMine, dig: casDig, finish: casFinishMine, check: casCheckBailout, state: () => ({ active: CS.mine.active, left: Math.max(0, CS.mine.end - Date.now()), coal: CS.mine.coal, inMine: CS.inMine }) };
})();
