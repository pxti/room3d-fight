/* ================= LIVE SHARED PC MONITOR (getDisplayMedia -> 3D monitor + WebRTC relay) =================
   - Seated at the desk PC you can enter "PC focus": mouse-look, movement and combat keys lock, the cursor is free.
   - Desktop browsers pick a tab/window with getDisplayMedia(); the stream is drawn on the desk monitor via VideoTexture
     and relayed to every connected peer over direct PeerJS media calls so they see it on the 3D monitor too.
   - Mobile users get a hint that screen sharing needs a desktop browser (the button is hidden). */
const PC16 = {
  focus: false, local: null, remote: null, viewers: new Map(), calls: new Map(), sharing: new Set(),
  video: null, texture: null, plane: null, panel: null, statusEl: null, shareBtn: null, prevSeated: false, retryWired: false
};

/* ---------- 3D monitor overlay plane (matches the main desk monitor in part_02_props: local (0.04,1.07,1.60), ry = PI+0.06) ---------- */
(() => {
  const ry = Math.PI + 0.06, dx = Math.sin(ry), dz = Math.cos(ry);
  const g = new THREE.PlaneGeometry(0.585, 0.325);
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false });
  const p = new THREE.Mesh(g, m);
  p.position.set(0.04 + dx * 0.0175, 1.074, 1.60 + dz * 0.0175);
  p.rotation.y = ry;
  p.renderOrder = 4; p.visible = false;
  p.matrixAutoUpdate = false; p.updateMatrix();
  (typeof worldRoot !== 'undefined' ? worldRoot : scene).add(p);
  PC16.plane = p;
})();

/* ---------- hidden video helpers ---------- */
function pc16MakeVideo(stream) {
  const v = document.createElement('video');
  v.playsInline = true; v.setAttribute('playsinline', ''); v.muted = true; v.autoplay = true;
  v.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1;';
  v.srcObject = stream;
  document.body.appendChild(v);
  const kick = () => { const pr = v.play(); if (pr && pr.catch) pr.catch(() => { }); };
  kick();
  v.addEventListener('loadeddata', kick, { once: true });
  return v;
}
function pc16Texture(video) {
  const vt = new THREE.VideoTexture(video);
  vt.minFilter = THREE.LinearFilter; vt.magFilter = THREE.LinearFilter;
  vt.generateMipmaps = false; vt.encoding = THREE.sRGBEncoding; vt.needsUpdate = true;
  return vt;
}
function pc16ShowTexture(tex) {
  const m = PC16.plane.material;
  if (m.map && m.map !== tex) { try { m.map.dispose(); } catch (e) { } }
  m.map = tex || null; m.needsUpdate = true;
  PC16.plane.visible = !!tex;
}
function pc16RetryOnTap() {
  // autoplay fallback: a user tap resumes a paused video element
  if (PC16.retryWired) return; PC16.retryWired = true;
  const h = () => {
    if (PC16.video && PC16.video.paused) { const pr = PC16.video.play(); if (pr && pr.catch) pr.catch(() => { }); }
    PC16.viewers.forEach(v => { if (v.video && v.video.paused) { const pr = v.video.play(); if (pr && pr.catch) pr.catch(() => { }); } });
  };
  addEventListener('pointerdown', h, { passive: true });
  addEventListener('touchstart', h, { passive: true });
}

/* ---------- data relay helpers (PeerJS star hub relays unknown types) ---------- */
function pc16Send(msg) {
  if (typeof mpRelay !== 'function') return;
  if (typeof mpNetActive === 'function' && mpNetActive()) {
    if (MP.isHost) mpRelay(msg, null);
    else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
  }
}
function pc16PeerIds() {
  const ids = new Set();
  if (!MP || !MP.peer) return [];
  if (MP.isHost) { MP.conns.forEach((c, id) => { if (c.open) ids.add(id); }); }
  else {
    if (MP.hostConn && MP.hostConn.peer && MP.hostConn.open) ids.add(MP.hostConn.peer);
    MP.remotes.forEach((r, id) => { if (id && id !== MP.myId && !String(id).startsWith('bot')) ids.add(id); });
  }
  ids.delete(MP.myId);
  return [...ids];
}

/* ---------- local screen share ---------- */
async function pc16StartShare() {
  if (IS_MOBILE || !navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    showToast('SCREEN SHARING REQUIRES A DESKTOP BROWSER', false);
    return false;
  }
  if (PC16.local) { pc16StopShare(true); return false; }
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 15, max: 15 }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false
    });
  } catch (err) {
    showToast('SCREEN SHARE CANCELLED', false);
    return false;
  }
  try { stream.getVideoTracks().forEach(t => t.applyConstraints({ frameRate: { max: 15 } }).catch(() => { })); } catch (e) { }
  PC16.local = stream;
  try { localStorage.setItem('room3d-shared', '1'); } catch (e) { }
  const video = pc16MakeVideo(stream);
  PC16.video = video;
  PC16.texture = pc16Texture(video);
  if (!PC16.remote) pc16ShowTexture(PC16.texture);
  pc16RetryOnTap();
  const vt = stream.getVideoTracks()[0];
  if (vt) {
    vt.addEventListener('ended', () => { if (PC16.local === stream) { pc16StopShare(true); showToast('SCREEN SHARE ENDED', false); } });
  }
  // relay the stream to every connected peer over PeerJS media calls (metadata tells the receiver it is a screen, not voice)
  pc16PeerIds().forEach(pid => {
    try {
      const call = MP.peer.call(pid, stream, { metadata: { kind: 'screen', from: MP.myId, n: MP.name } });
      if (!call) return;
      PC16.calls.set(pid, call);
      const drop = () => { if (PC16.calls.get(pid) === call) PC16.calls.delete(pid); };
      call.on('close', drop); call.on('error', drop);
    } catch (e) { }
  });
  pc16Send({ t: 'screenshare', act: 'start', i: MP.myId, n: MP.name });
  pc16UpdatePanel();
  showToast('YOU ARE SHARING YOUR SCREEN', true);
  return true;
}
function pc16StopShare(announce) {
  const stream = PC16.local;
  if (!stream && !PC16.video && !PC16.texture) return;
  PC16.local = null;
  PC16.calls.forEach(call => { try { call.close(); } catch (e) { } });
  PC16.calls.clear();
  if (stream) { try { stream.getTracks().forEach(t => t.stop()); } catch (e) { } }
  if (PC16.video) { try { PC16.video.pause(); } catch (e) { } PC16.video.srcObject = null; if (PC16.video.parentNode) PC16.video.parentNode.removeChild(PC16.video); PC16.video = null; }
  if (PC16.texture) { try { PC16.texture.dispose(); } catch (e) { } PC16.texture = null; }
  if (!PC16.remote) pc16ShowTexture(null);
  if (announce) pc16Send({ t: 'screenshare', act: 'stop', i: MP.myId });
  pc16UpdatePanel();
}

/* ---------- receiving a shared screen from another peer ---------- */
function pc16RouteIncomingCall(call) {
  const md = call && call.metadata;
  if (!md || md.kind !== 'screen') return false;
  const pid = call.peer;
  try { call.answer(); } catch (e) { try { call.answer(new MediaStream()); } catch (e2) { try { call.close(); } catch (e3) { } return true; } }
  const drop = () => { const v = PC16.viewers.get(pid); if (v && v.call === call) pc16DropViewer(pid); };
  call.on('close', drop); call.on('error', drop);
  call.on('stream', stream => {
    if (!stream) return;
    pc16DropViewer(pid);
    const video = pc16MakeVideo(stream);
    const tex = pc16Texture(video);
    PC16.viewers.set(pid, { call, video, tex, name: (md && md.n) || 'Player' });
    if (!PC16.local) { pc16ShowTexture(tex); PC16.remote = pid; }
    pc16RetryOnTap();
    pc16UpdatePanel();
    showToast(String((md && md.n) || 'A PLAYER').toUpperCase() + ' IS SHARING THEIR SCREEN', false);
  });
  return true;
}
function pc16DropViewer(pid) {
  const v = PC16.viewers.get(pid); if (!v) return;
  PC16.viewers.delete(pid);
  try { v.video.pause(); } catch (e) { }
  try { v.video.srcObject = null; } catch (e) { }
  if (v.video.parentNode) v.video.parentNode.removeChild(v.video);
  try { v.tex.dispose(); } catch (e) { }
  if (PC16.remote === pid) {
    PC16.remote = null;
    const next = PC16.viewers.values().next();
    if (!next.done) { const n = next.value; PC16.remote = [...PC16.viewers.keys()][0]; pc16ShowTexture(PC16.local && PC16.texture ? PC16.texture : n.tex); }
    else pc16ShowTexture(PC16.local ? PC16.texture : null);
  }
  pc16UpdatePanel();
}
function pc16DropAllViewers() { [...PC16.viewers.keys()].forEach(pc16DropViewer); }

/* ---------- PC focus: enter/exit + control lock ---------- */
function pc16Panel() {
  if (PC16.panel) return PC16.panel;
  const el = document.createElement('div'); el.id = 'pc-panel';
  el.innerHTML = `
    <div class="pcp-head"><span class="pcp-kicker">DESK PC · LIVE MONITOR</span><button id="pc-close" class="modal-x" aria-label="Close PC">✕</button></div>
    <div id="pc-status" class="pcp-status">No screen shared.</div>
    <div class="pcp-row"><button id="pc-share" class="primary-btn">SHARE SCREEN</button><button id="pc-hint" class="ghost-btn">ESC / E — CLOSE PC</button></div>
    <div class="pcp-note">Pick a browser tab or window. Everyone in the room sees it live on the 3D monitor.</div>`;
  document.body.appendChild(el);
  const st = document.createElement('style');
  st.textContent = `#pc-panel{position:fixed;left:50%;bottom:54px;transform:translateX(-50%);z-index:40;width:min(430px,92vw);padding:12px 14px 11px;border-radius:16px;background:linear-gradient(180deg,rgba(20,17,30,.94),rgba(9,8,14,.9));border:1px solid rgba(255,255,255,.14);box-shadow:0 16px 44px rgba(0,0,0,.5);font:12px/1.35 "Segoe UI",system-ui,sans-serif;color:#e9e5f2;display:none;backdrop-filter:blur(10px)}
    #pc-panel.show{display:block}
    #pc-panel .pcp-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:7px}
    #pc-panel .pcp-kicker{font-size:9px;letter-spacing:.24em;color:#ff9a7a;font-weight:700}
    #pc-panel .pcp-status{padding:6px 9px;border-radius:9px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);font-size:11px;color:#cfc9dc;margin-bottom:8px}
    #pc-panel .pcp-row{display:flex;gap:8px;flex-wrap:wrap}
    #pc-panel .pcp-row .primary-btn,#pc-panel .pcp-row .ghost-btn{height:34px;padding:0 13px;font-size:9.5px;letter-spacing:.12em}
    #pc-panel .pcp-note{margin-top:7px;font-size:9.5px;color:#9188a5;line-height:1.35}
    body.mobile #pc-panel{display:none !important}`;
  document.head.appendChild(st);
  PC16.panel = el;
  PC16.statusEl = el.querySelector('#pc-status');
  const share = el.querySelector('#pc-share');
  PC16.shareBtn = share;
  if (IS_MOBILE) share.style.display = 'none';
  share.addEventListener('click', e => { e.stopPropagation(); if (PC16.local) pc16StopShare(true); else pc16StartShare(); });
  el.querySelector('#pc-close').addEventListener('click', e => { e.stopPropagation(); pc16ExitFocus(); });
  el.addEventListener('pointerdown', e => e.stopPropagation());
  return el;
}
function pc16UpdatePanel() {
  if (!PC16.panel) return;
  const el = PC16.statusEl; if (!el) return;
  if (PC16.local) {
    el.textContent = 'You are sharing your screen · ' + PC16.calls.size + ' viewer' + (PC16.calls.size === 1 ? '' : 's');
  } else if (PC16.viewers.size) {
    const names = [...PC16.viewers.values()].map(v => v.name).join(', ');
    el.textContent = 'Watching ' + names + "'s screen";
  } else el.textContent = 'No screen shared.';
  if (PC16.shareBtn) PC16.shareBtn.textContent = PC16.local ? 'STOP SHARING' : 'SHARE SCREEN';
}
function pc16EnterFocus() {
  if (IS_MOBILE || PC16.focus) return false;
  PC16.focus = true;
  PC16.prevSeated = seated;
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { }
  const p = pc16Panel(); p.classList.add('show');
  drag.on = false;
  keys.KeyW = keys.KeyS = keys.KeyA = keys.KeyD = keys.KeyQ = false;
  for (const k in keys) keys[k] = false;
  pc16UpdatePanel();
  if (typeof sfx === 'function') sfx('ui', 0.8);
  return true;
}
function pc16ExitFocus(fromStand) {
  if (!PC16.focus) return;
  PC16.focus = false;
  if (PC16.panel) PC16.panel.classList.remove('show');
  for (const k in keys) keys[k] = false;
  drag.on = false;
  // stopping the share on exit keeps tracks/textures clean (and notifies peers)
  if (PC16.local) pc16StopShare(true);
  if (!fromStand && seated) { try { standUp(); } catch (e) { } }
  document.body.classList.remove('pc-focus');
}
document.body.classList.remove('pc-focus');

/* ---------- keyboard + mouse capture while focused (blocks movement, combat, hotkeys cleanly) ---------- */
addEventListener('keydown', e => {
  if (IS_MOBILE) return;
  if (PC16.focus) {
    if (e.repeat) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (e.code === 'KeyE' || e.code === 'Escape') { pc16ExitFocus(); e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (e.code === 'KeyN') { if (PC16.local) pc16StopShare(true); else pc16StartShare(); e.stopImmediatePropagation(); e.preventDefault(); return; }
    // block every gameplay key while the PC is focused
    e.stopImmediatePropagation(); e.preventDefault();
    return;
  }
  if (e.code === 'KeyE' && playing && seated && !anyModalOpen()) {
    if (pc16EnterFocus()) { e.stopImmediatePropagation(); e.preventDefault(); }
  }
}, true);
addEventListener('mousedown', e => {
  if (PC16.focus && (e.target === renderer.domElement || document.body === e.target)) {
    e.stopImmediatePropagation(); e.preventDefault();
  }
}, true);

/* ---------- per-frame hook ---------- */
frameHooks.push((dt) => {
  // leaving the chair by any other route (Space / WASD stand) also exits PC focus + stops sharing
  if (PC16.focus && PC16.prevSeated && !seated) pc16ExitFocus(true);
  PC16.prevSeated = seated;
  if (PC16.focus) {
    document.body.classList.add('pc-focus');
    for (const k in keys) keys[k] = false;
    drag.on = false;
    player.vx = 0; player.vz = 0;
    MOVE.blocking = false; MOVE.rollT = 0;
    if (FIGHT && FIGHT.atk && FIGHT.atk.on) FIGHT.atk.on = false;
    if (FIGHT && FIGHT.dead) pc16ExitFocus(true);
    // PC prompt
    promptText = 'E — close the PC · N — ' + (PC16.local ? 'stop sharing' : 'share screen');
    const el = $('#prompt');
    if (el && el.textContent !== promptText) { el.textContent = promptText; el.classList.add('show'); }
  } else if (playing && seated && !IS_MOBILE && !anyModalOpen()) {
    // seated at the desk: offer the PC interaction (part_03 had no prompt for it)
    if (!promptText) {
      promptText = 'E — use the PC';
      const el = $('#prompt'); if (el) { el.textContent = promptText; el.classList.add('show'); }
    }
  }
});

/* ---------- extra message handling (wraps part_07 handleExtraMsg) ---------- */
(function () {
  const prev = (typeof handleExtraMsg === 'function') ? handleExtraMsg : null;
  handleExtraMsg = function (d) {
    if (d && d.t === 'screenshare') {
      if (d.i === MP.myId) return true;
      if (d.act === 'start') { PC16.sharing.add(d.i); showToast(String(d.n || 'A PLAYER').toUpperCase() + ' IS SHARING THEIR SCREEN', false); }
      else { PC16.sharing.delete(d.i); pc16DropViewer(d.i); }
      return true;
    }
    return prev ? prev(d) : false;
  };
})();

/* ---------- cleanup on leave ---------- */
(function () {
  if (typeof mpLeave === 'function') {
    const prevLeave = mpLeave;
    mpLeave = function (silent) {
      try { if (PC16.focus) pc16ExitFocus(true); } catch (e) { }
      try { pc16StopShare(false); pc16DropAllViewers(); } catch (e) { }
      PC16.sharing.clear();
      return prevLeave(silent);
    };
  }
})();

/* ---------- ROOM panel buttons ---------- */
(function () {
  const linkRow = document.querySelector('#mp-link');
  const row = linkRow ? linkRow.closest('.mp-row') : null;
  if (row) row.insertAdjacentHTML('afterend', '<div class="mp-row"><button id="mp-share" class="mp-half">SHARE SCREEN</button><button id="mp-pc" class="mp-half">USE PC</button></div>');
  const sb = document.getElementById('mp-share'), ub = document.getElementById('mp-pc');
  if (sb) {
    if (IS_MOBILE) sb.style.display = 'none';
    sb.addEventListener('click', e => {
      e.stopPropagation();
      if (IS_MOBILE) { showToast('SCREEN SHARING REQUIRES A DESKTOP BROWSER', false); return; }
      if (PC16.local) pc16StopShare(true); else if (!PC16.focus) { if (seated) pc16EnterFocus(); else showToast('SIT AT THE DESK PC FIRST (E)', false); pc16StartShare(); } else pc16StartShare();
    });
  }
  if (ub) ub.addEventListener('click', e => {
    e.stopPropagation();
    if (IS_MOBILE) { showToast('USE THE PC FROM A DESKTOP BROWSER', false); return; }
    if (PC16.focus) pc16ExitFocus(); else if (seated) pc16EnterFocus(); else showToast('SIT AT THE DESK CHAIR FIRST (E)', false);
  });
})();

/* ---------- debug handle ---------- */
window.__screen = {
  enter: pc16EnterFocus, exit: pc16ExitFocus, startShare: pc16StartShare, stopShare: () => pc16StopShare(true),
  state: () => ({ focus: PC16.focus, sharing: !!PC16.local, viewers: PC16.viewers.size, sendingTo: PC16.calls.size, planeVisible: !!(PC16.plane && PC16.plane.visible), remote: PC16.remote })
};
