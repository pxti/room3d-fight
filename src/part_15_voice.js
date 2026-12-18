/* ================= PART 15: PROXIMITY VOICE ACOUSTICS · PRESENCE · EMOTES =================
   - Wraps the existing proximity voice (part_05: MP.voice, voiceAttach, voiceUpdateAudio, voiceRemoveAudio,
     voiceApplyTalk, mpOnData, mpRemoveRemote, handleExtraMsg) without editing any earlier part.
   - Each remote voice gets a WebAudio graph: MediaStreamSource -> lowpass -> (dry + wet->convolver) -> master -> destination.
     * distance fade 1.5 m .. 7.0 m (smoothstep, silent at 7 m+)
     * LOW-PASS MUFFLED (~700 Hz) when speaker and listener are in different rooms (or the cream door is closed),
       12 kHz when they share a room; smooth per-frame interpolation via setTargetAtTime at a ~10 Hz update rate
     * wet/dry room echo via a procedurally generated 0.35 s decaying-noise impulse response (once), wet mix by listener room:
       bathroom 0.35 / hall 0.20 / living 0.18 / bedroom 0.12 / outside 0.08
     * the <audio> element stays as fallback (volume 0 while the graph is live) and gets the element volume when no AudioContext.
   - Speaking indicator (green dot-ring sprite at y ~2.28 above each remote avatar) fed by wave-analyser level + voice announce
     + push-to-talk presence; typing indicator ('...' sprite) from throttled {t:'presence'} messages (2.5 s timeout).
   - Join/leave system lines in #mp-chatlog (+ sfx('ui')) detected from MP.remotes changes.
   - 6 emotes (radial emote wheel: HUD smiley button + desktop B hold/release; legacy Digit1-6 fallback disabled while the finisher chooser is offered):
     WAVE, LAUGH, TAUNT, DANCE, POINT, GG. Broadcast as {t:'emote'} and exposed as window.__emote / window.__gesture, with a
     procedural gesture pose. Wheel DOM is built once at load; state/API on window.__emoteWheel = { open, close, toggle, state, commit }. */

const V2_NEAR = 1.5, V2_FAR = 7.0, V2_CUT_OPEN = 12000, V2_CUT_MUFFLED = 700, V2_IR_SECONDS = 0.35;
const V2_WET = { bathroom: 0.35, hall: 0.20, living: 0.18, doorway: 0.16, bedroom: 0.12, outside: 0.08 };
const V2_EMOTES = [
  { id: 'wave',  icon: '👋', label: 'WAVE',  text: '👋 wave',  dur: 1.4 },
  { id: 'laugh', icon: '😂', label: 'LAUGH', text: '😂 laugh', dur: 1.2 },
  { id: 'taunt', icon: '😤', label: 'TAUNT', text: '😤 taunt', dur: 1.2 },
  { id: 'dance', icon: '💃', label: 'DANCE', text: '💃 dance', dur: 2.0 },
  { id: 'point', icon: '👉', label: 'POINT', text: '👉 point', dur: 1.2 },
  { id: 'gg',    icon: '🤝', label: 'GG',    text: '🤝 gg',    dur: 1.2 },
  { id: 'cry',   icon: '😭', label: 'CRY',   text: '😭 cry',   dur: 1.4 },
  { id: 'clap',  icon: '👏', label: 'CLAP',  text: '👏 clap',  dur: 1.2 },
  { id: 'thumbs',icon: '👍', label: 'THUMBS',text: '👍 thumbs',dur: 1.0 },
  { id: 'angry', icon: '😡', label: 'ANGRY', text: '😡 angry', dur: 1.2 },
  { id: 'sleep', icon: '😴', label: 'SLEEP', text: '😴 sleep', dur: 2.0 },
  { id: 'flex',  icon: '💪', label: 'FLEX',  text: '💪 flex',  dur: 1.4 }
];

const V2 = {
  clock: 0, acc: 0, frameDt: 0,
  listenerRoom: 'bedroom', doorK: 0,
  ctx: null, ir: null,
  graphs: new Map(),        // id -> audio node chain
  state: new Map(),         // id -> latest acoustics snapshot
  speaking: new Set(),      // remote ids currently speaking
  announce: new Set(),      // remote ids with voice announce on
  talkUntil: new Map(),     // id -> clock deadline (push-to-talk presence)
  typingUntil: new Map(),   // id -> clock deadline (typing presence)
  prevIds: new Set(),       // remotes present on the previous 10 Hz tick
  prevNames: new Map(),     // id -> last seen name (for leave lines)
  localEmote: null,
  chatEl: null, sel: false,
  lastTypeSent: -99, sentTyping: false,
  lastTalkSent: -99, sentTalk: false, sentTalkState: null,
  speakTex: null, typingTex: null, speakMat: null, typingMat: null
};

/* ---------- room helper (scaled world coords) ---------- */
function roomOf(x, z) {
  const K = WORLD_SCALE;
  if (x >= BATH.x1 && x <= BATH.x2 && z >= BATH.z1 && z <= BATH.z2) return 'bathroom';
  if (x >= SPARE.x1 && x <= SPARE.x2 && z >= SPARE.z1 && z <= SPARE.z2) return 'spare room';
  if (x >= LIVING.x1 && x <= LIVING.x2 && z >= LIVING.z1 && z <= LIVING.z2) return 'living';
  if (x >= HALL.x1 && x <= HALL.x2 && z >= HALL.z1 && z <= HALL.z2) return 'hall';
  if (x > -ROOM.hw * K && x < ROOM.hw * K && z > -ROOM.hd * K && z < ROOM.hd * K) return 'bedroom';
  // cream-door threshold between the bedroom and the living room
  if (x > DOOR_WAY.x1 - 0.14 && x < DOOR_WAY.x2 + 0.14 && z > ROOM.hd * K - 0.08 && z < LIVING.z1 + 0.08)
    return DOOR.k > 0.5 ? 'doorway' : 'bedroom';
  return 'outside';
}

/* ---------- separation -> lowpass cutoff target ---------- */
function v2CutoffTarget(lr, sr) {
  if (lr === sr) return V2_CUT_OPEN;
  const bedLiv = (lr === 'bedroom' && sr === 'living') || (lr === 'living' && sr === 'bedroom');
  const isBedLiv = v => v === 'bedroom' || v === 'living' || v === 'doorway';
  const doorPass = (lr === 'doorway' || sr === 'doorway') && isBedLiv(lr) && isBedLiv(sr);
  if (bedLiv || doorPass) {
    const k = DOOR.k < 0 ? 0 : DOOR.k > 1 ? 1 : DOOR.k;
    return V2_CUT_MUFFLED + (V2_CUT_OPEN - V2_CUT_MUFFLED) * k * k;
  }
  return V2_CUT_MUFFLED;   // different rooms / bathroom portal / hall / outside
}

/* ---------- indicator sprites (one shared texture + material pair) ---------- */
V2.speakTex = canvasTex(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(67,224,138,0.95)'; g.lineWidth = 4;
  g.beginPath(); g.arc(32, 32, 19, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#43e08a';
  g.beginPath(); g.arc(32, 32, 10, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.beginPath(); g.arc(32, 32, 3, 0, Math.PI * 2); g.fill();
});
V2.typingTex = canvasTex(128, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(12,10,18,0.78)';
  g.beginPath(); g.roundRect(4, 12, w - 8, 40, 20); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.26)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(40 + i * 24, 32, 5, 0, Math.PI * 2); g.fill(); }
});
V2.speakMat = new THREE.SpriteMaterial({ map: V2.speakTex, transparent: true, depthWrite: false, fog: false });
V2.typingMat = new THREE.SpriteMaterial({ map: V2.typingTex, transparent: true, depthWrite: false, fog: false });

V2.listenerRoom = roomOf(player.x, player.z);

/* ---------- CSS + chat system lines (wheel/button CSS lives in style.css; #mp-emotes strip removed) ---------- */
(function v2InitUi() {
  const st = document.createElement('style');
  st.id = 'v2-style';
  st.textContent =
    '#mp-chatlog div.v2-sys{color:#8fd0c8;font-style:italic}' +
    '#mp-chatlog div.v2-sys:last-child{color:#8fd0c8}';
  document.head.appendChild(st);
})();

/* ---------- radial emote wheel (preallocated DOM, built once) + HUD smiley button ---------- */
const V2_EMOTE_COL = ['#5fd8ff', '#ffd166', '#ff6b5c', '#c58bff', '#72e6a1', '#ffa94d'];
const EW = {
  open: false, hot: -1, lastId: '', lastAt: -99, cd: 0.4,
  pointerId: null, keyHeld: false, cancelHot: false,
  cx: 0, cy: 0, rad: 1, lx: 0, ly: 0, netWas: false,
  el: null, disc: null, btn: null, cells: [], t0: 0
};
function ewNow() {
  return (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) * 0.001;
}
(function v2WheelUi() {
  const w = document.createElement('div');
  w.id = 'emote-wheel';
  w.setAttribute('aria-hidden', 'true');
  let html = '<div id="ew-disc" role="menu" aria-label="Emote wheel">';
  for (let i = 0; i < V2_EMOTES.length; i++) {
    const em = V2_EMOTES[i];
    html += '<div class="ew-wedge" role="menuitem" data-emote="' + em.id + '" data-i="' + i + '" style="--i:' + i + ';--c:' + V2_EMOTE_COL[i] + '">' +
      '<span class="ew-edge"></span><span class="ew-fill"></span>' +
      '<span class="ew-inner"><span class="ew-ico">' + em.icon + '</span><span class="ew-lbl">' + em.label + '</span></span></div>';
  }
  html += '<div id="ew-cancel" aria-label="Cancel"><span class="ew-cx">✕</span><span class="ew-cl">CANCEL</span></div></div>';
  w.innerHTML = html;
  document.body.appendChild(w);
  EW.el = w;
  EW.disc = w.querySelector('#ew-disc');
  const cells = w.querySelectorAll('.ew-wedge');
  for (let i = 0; i < cells.length; i++) EW.cells.push(cells[i]);

  const btn = document.createElement('button');
  btn.id = 'emote-btn'; btn.type = 'button';
  btn.title = 'Emote wheel (B)'; btn.setAttribute('aria-label', 'Emote wheel');
  btn.innerHTML = '<span aria-hidden="true">🙂</span>';
  document.body.appendChild(btn);
  EW.btn = btn;
  let btnPt = -9;
  btn.addEventListener('pointerdown', function (e) {
    e.preventDefault(); e.stopPropagation();
    btnPt = ewNow();
    if (document.body.classList.contains('modal-open')) return;
    if (!EW.open && !document.body.classList.contains('playing')) return;
    v2WheelToggle();
  });
  btn.addEventListener('click', function (e) {   // keyboard / programmatic click fallback (pointerdown already handled the pointer path)
    e.stopPropagation();
    if (ewNow() - btnPt < 0.6) return;
    if (document.body.classList.contains('modal-open')) return;
    if (!EW.open && !document.body.classList.contains('playing')) return;
    v2WheelToggle();
  });

  const disc = EW.disc;
  disc.addEventListener('pointerdown', function (e) {
    if (!EW.open) return;
    e.preventDefault(); e.stopPropagation();
    EW.pointerId = e.pointerId;
    v2WheelMeasure();
    v2WheelPoint(e.clientX, e.clientY);
    try { disc.setPointerCapture(e.pointerId); } catch (err) { }
  });
  disc.addEventListener('pointermove', function (e) {
    if (!EW.open || EW.pointerId !== e.pointerId) return;
    e.preventDefault(); e.stopPropagation();
    v2WheelPoint(e.clientX, e.clientY);
  });
  const endPtr = function (e) {
    if (EW.pointerId !== e.pointerId) return;
    EW.pointerId = null;
    try { disc.releasePointerCapture(e.pointerId); } catch (err) { }
    if (!EW.open) return;
    if (e.type === 'pointerup') {
      v2WheelMeasure(); v2WheelPoint(e.clientX, e.clientY);
      if (EW.hot >= 0) v2WheelCommit(EW.hot); else v2WheelClose();
    } else v2WheelClose();
  };
  disc.addEventListener('pointerup', endPtr);
  disc.addEventListener('pointercancel', endPtr);
  disc.addEventListener('lostpointercapture', function (e) {
    if (EW.pointerId === e.pointerId) { EW.pointerId = null; if (EW.open) v2WheelClose(); }
  });
  disc.addEventListener('click', function (e) {  // synthetic / accessibility clicks (real pointer commits on pointerup)
    if (!EW.open) return;
    e.preventDefault(); e.stopPropagation();
    v2WheelMeasure(); v2WheelPoint(e.clientX, e.clientY);
    if (EW.hot >= 0) v2WheelCommit(EW.hot); else v2WheelClose();
  });
})();

function v2WheelMeasure() {
  if (!EW.disc) return;
  const r = EW.disc.getBoundingClientRect();
  const d = EW.disc.offsetWidth || r.width;   // offsetWidth ignores the scale() open/close transition
  EW.cx = r.left + r.width / 2; EW.cy = r.top + r.height / 2; EW.rad = Math.max(1, d / 2);
}
function v2WheelAngle(dx, dy) {
  let a = Math.atan2(dx, -dy) * 57.29577951308232;   // 0 = up, clockwise
  if (a < 0) a += 360;
  return a;
}
function v2WheelSetHot(i) {
  if (EW.hot === i) return;
  const prev = EW.hot;
  EW.hot = i;
  if (prev >= 0 && EW.cells[prev]) EW.cells[prev].classList.remove('hot');
  if (i >= 0 && EW.cells[i]) EW.cells[i].classList.add('hot');
  if (EW.disc) EW.disc.setAttribute('data-hot', i >= 0 ? V2_EMOTES[i].id : '');
}
function v2WheelCancelHot(on) {
  if (EW.cancelHot === on) return;
  EW.cancelHot = on;
  if (EW.disc) EW.disc.classList.toggle('ew-cancelhot', on);
}
function v2WheelPoint(x, y) {
  const dx = x - EW.cx, dy = y - EW.cy;
  const d = Math.sqrt(dx * dx + dy * dy), R = EW.rad;
  if (d < R * 0.30) { v2WheelSetHot(-1); v2WheelCancelHot(true); return; }   // centre cancel circle
  if (d > R * 1.06) { v2WheelSetHot(-1); v2WheelCancelHot(false); return; }  // outside the disc
  v2WheelCancelHot(false);
  v2WheelSetHot(Math.floor((v2WheelAngle(dx, dy) + 30) / 60) % V2_EMOTES.length);
}
function v2WheelOpen() {
  if (EW.open) return true;
  if (document.body.classList.contains('modal-open')) return false;
  if (typeof anyModalOpen === 'function') { try { if (anyModalOpen()) return false; } catch (err) { } }
  EW.open = true; EW.hot = -1; EW.cancelHot = false; EW.lx = 0; EW.ly = 0; EW.pointerId = null;
  if (EW.el) { EW.el.classList.add('open'); EW.el.setAttribute('aria-hidden', 'false'); }
  if (EW.btn) EW.btn.classList.add('open');
  v2WheelMeasure();
  return true;
}
function v2WheelClose() {
  if (!EW.open) return false;
  EW.open = false; EW.keyHeld = false; EW.pointerId = null; EW.lx = 0; EW.ly = 0;
  v2WheelSetHot(-1); v2WheelCancelHot(false);
  if (EW.el) { EW.el.classList.remove('open'); EW.el.setAttribute('aria-hidden', 'true'); }
  if (EW.btn) EW.btn.classList.remove('open');
  return true;
}
function v2WheelToggle() { return EW.open ? v2WheelClose() : v2WheelOpen(); }
function v2WheelCommit(i) {
  const em = V2_EMOTES[i];
  if (!em) { v2WheelClose(); return false; }
  const now = ewNow();
  v2WheelClose();
  if (now >= EW.lastAt + EW.cd) {
    EW.lastAt = now; EW.lastId = em.id;
    v2Emote(em.id);
  }
  return true;
}
function v2FinisherOffered() {
  const fb = document.getElementById('finishbar');
  if (fb && fb.classList.contains('show')) return true;
  try { if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.finisher && FIGHT.finisher.offer) return true; } catch (err) { }
  return false;
}

/* ---------- desktop hotkey B (tap to toggle, hold + release over a wedge to commit) + Esc ---------- */
function ewEditable(e) {
  const t = e.target;
  return !!(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable));
}
addEventListener('keydown', function (e) {
  if (ewEditable(e)) return;
  const code = e.code || '';
  if (code === 'KeyB') {
    if (document.body.classList.contains('modal-open')) return;
    e.preventDefault(); e.stopImmediatePropagation();   // shadows the old push-to-talk B binding while the wheel owns B
    if (e.repeat) return;
    if (EW.open) { if (!EW.keyHeld) v2WheelClose(); return; }
    if (!document.body.classList.contains('playing')) return;
    if (v2WheelOpen()) { EW.keyHeld = true; EW.t0 = ewNow(); }
    return;
  }
  if (code === 'Escape' && EW.open) {
    e.preventDefault(); e.stopImmediatePropagation();
    v2WheelClose();
  }
}, true);
addEventListener('keyup', function (e) {
  if ((e.code || '') !== 'KeyB' || ewEditable(e)) return;
  if (!EW.keyHeld) return;
  e.preventDefault(); e.stopImmediatePropagation();
  EW.keyHeld = false;
  if (!EW.open) return;
  if (ewNow() - EW.t0 < 0.24) return;                   // quick tap = toggle: stay open for a mouse click
  if (EW.hot >= 0) v2WheelCommit(EW.hot); else v2WheelClose();
}, true);

/* ---------- legacy Digit1-6 fallback (never while the finisher bar is offered) ---------- */
addEventListener('keydown', function (e) {
  if (e.repeat) return;
  if (ewEditable(e)) return;
  if (document.body.classList.contains('modal-open')) return;
  if (typeof anyModalOpen === 'function') { try { if (anyModalOpen()) return; } catch (err) { } }
  if (EW.open) return;
  if (v2FinisherOffered()) return;
  let idx = -1;
  if (e.code && e.code.length === 6 && e.code.indexOf('Digit') === 0) { const n = +e.code.charAt(5); if (n >= 1 && n <= V2_EMOTES.length) idx = n - 1; }
  else if (e.key && e.key.length === 1 && e.key >= '1' && e.key <= String(V2_EMOTES.length)) idx = +e.key - 1;
  if (idx < 0) return;
  const now = ewNow();
  if (now < EW.lastAt + EW.cd) return;
  const em = V2_EMOTES[idx];
  if (em) { EW.lastAt = now; EW.lastId = em.id; v2Emote(em.id); }
});

/* ---------- pointer / hover / safety-net close paths ---------- */
// clicking anything that is not the disc or the emote button cancels + closes (capture phase so it also sees
// mobile controls that call stopPropagation; we never stop the event, so gameplay inputs keep working)
addEventListener('pointerdown', function (e) {
  if (!EW.open) return;
  const t = e.target;
  if (EW.disc && t && (t === EW.disc || (EW.disc.contains && EW.disc.contains(t)))) return;
  if (EW.btn && t && (t === EW.btn || (EW.btn.contains && EW.btn.contains(t)))) return;
  v2WheelClose();
}, true);
addEventListener('mousemove', function (e) {
  if (!EW.open) return;
  if (document.pointerLockElement) {
    // pointer-locked desktop: steer the wheel with accumulated mouse movement from the open point
    EW.lx += e.movementX || 0; EW.ly += e.movementY || 0;
    const d = Math.sqrt(EW.lx * EW.lx + EW.ly * EW.ly);
    if (d < 10) { v2WheelSetHot(-1); v2WheelCancelHot(true); }
    else { v2WheelCancelHot(false); v2WheelSetHot(Math.floor((v2WheelAngle(EW.lx, EW.ly) + 30) / 60) % V2_EMOTES.length); }
    return;
  }
  if (EW.pointerId != null) return;
  v2WheelPoint(e.clientX, e.clientY);
}, false);
addEventListener('blur', function () { if (EW.open) v2WheelClose(); });
addEventListener('pagehide', function () { if (EW.open) v2WheelClose(); });
document.addEventListener('visibilitychange', function () { if (document.hidden && EW.open) v2WheelClose(); });
document.addEventListener('pointerlockchange', function () { if (!document.pointerLockElement && EW.open) v2WheelClose(); });
addEventListener('resize', function () { if (EW.open) v2WheelMeasure(); });
if (typeof MutationObserver === 'function') {
  new MutationObserver(function () {
    if (!EW.open) return;
    const c = document.body.classList;
    if (c.contains('modal-open') || c.contains('lobby')) v2WheelClose();
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
}

/* ---------- emote catalogue lookup + sending ---------- */
function v2FindEmote(k) {
  if (k == null) return null;
  if (typeof k === 'number') {
    if (!isFinite(k)) return null;
    const i = (k >= 1 && k <= V2_EMOTES.length) ? k - 1 : k;
    return V2_EMOTES[i] || null;
  }
  if (typeof k === 'object') {
    if (k.id) return v2FindEmote(k.id);
    return null;
  }
  const s = String(k).trim();
  const low = s.toLowerCase();
  for (let i = 0; i < V2_EMOTES.length; i++) {
    const e = V2_EMOTES[i];
    if (e.id === low || e.text.toLowerCase() === low || e.icon === s || String(i + 1) === s) return e;
  }
  return null;
}
function v2SendMsg(msg) {
  if (!mpNetActive()) return false;
  if (MP.isHost) mpRelay(msg, null);
  else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
  return true;
}
function v2Emote(idOrIndex) {
  const em = v2FindEmote(idOrIndex);
  if (!em) return false;
  const st = { id: em.id, t: 0, dur: em.dur, active: true };
  V2.localEmote = st;
  window.__emote = st;
  window.__gesture.active = true; window.__gesture.id = em.id; window.__gesture.phase = 0;
  if (MP.myId) v2SendMsg({ t: 'emote', i: MP.myId, n: MP.name || 'Player', emote: em.id, text: em.text });
  // emotes no longer show in chat bubble
  return true;
}

/* ---------- presence / emote relay message handling (wrapped handleExtraMsg) ---------- */
function v2HandleEmoteMsg(d) {
  if (!d.i || d.i === MP.myId) return;
  const em = v2FindEmote(d.emote) || v2FindEmote(d.text);
  const text = em ? em.text : String(d.text || d.emote || '').slice(0, 80);
  if (!text) return;
  const r = MP.remotes.get(d.i);
  const nm = d.n || (r && r.name) || 'Player';
  // emotes no longer show in chat bubble
  if (r && em) r.v2em = { id: em.id, t: 0, dur: em.dur };
  if (typeof window.__animEmote === 'function') { try { window.__animEmote(d.i, em ? em.id : d.emote); } catch (e) { } }
}
function v2HandlePresenceMsg(d) {
  const id = d.i;
  if (!id || id === MP.myId) return;
  if ('typing' in d) {
    if (d.typing) V2.typingUntil.set(id, V2.clock + 2.5);
    else { V2.typingUntil.delete(id); const r = MP.remotes.get(id); if (r && r.v2typing) r.v2typing.visible = false; }
  }
  if ('talk' in d) {
    if (d.talk) V2.talkUntil.set(id, V2.clock + 1.7);
    else V2.talkUntil.delete(id);
  }
}

/* ---------- chatlog system lines (join / leave) ---------- */
function v2LogSystem(text) {
  const log = document.getElementById('mp-chatlog'); if (!log) return;
  const line = document.createElement('div');
  line.className = 'v2-sys';
  line.textContent = String(text);
  log.appendChild(line);
  while (log.children.length > 4) log.removeChild(log.firstChild);
}

/* ---------- WebAudio graph: streaming source -> lowpass -> dry + wet(convolver) -> master -> destination ---------- */
function v2Impulse(ctx) {
  if (V2.ir) return V2.ir;
  try {
    const sr = Math.max(8000, ctx.sampleRate || 44100);
    const len = Math.max(1, Math.floor(sr * V2_IR_SECONDS));
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let energy = 0;
      for (let i = 0; i < len; i++) {
        const x = i / len;
        const env = Math.pow(1 - x, 2.2) * Math.exp(-x * 3.4);
        const v = (Math.random() * 2 - 1) * env;
        d[i] = v; energy += v * v;
      }
      const norm = energy > 1e-6 ? 0.55 / Math.sqrt(energy) : 1;
      for (let i = 0; i < len; i++) d[i] *= norm;
    }
    V2.ir = buf;
    return buf;
  } catch (e) { return null; }
}
function v2DestroyGraph(id) {
  const g = V2.graphs.get(id); if (!g) return;
  V2.graphs.delete(id);
  try { g.src.disconnect(); } catch (e) { }
  try { g.lp.disconnect(); } catch (e) { }
  try { g.dry.disconnect(); } catch (e) { }
  try { g.wet.disconnect(); } catch (e) { }
  try { g.conv.disconnect(); } catch (e) { }
  try { g.out.disconnect(); } catch (e) { }
  try { g.analyser.disconnect(); } catch (e) { }
  try { g.tap.disconnect(); } catch (e) { }
}
function v2BuildGraph(id, stream) {
  v2DestroyGraph(id);
  if (!stream) return null;
  let ctx = null;
  try { ctx = typeof audioCtx === 'function' ? audioCtx() : null; } catch (e) { ctx = null; }
  if (!ctx || typeof ctx.createMediaStreamSource !== 'function') return null;
  try {
    const src = ctx.createMediaStreamSource(stream);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = V2_CUT_OPEN; lp.Q.value = 0.5;
    const dry = ctx.createGain(); dry.gain.value = 1;
    const wet = ctx.createGain(); wet.gain.value = 0.12;
    const conv = ctx.createConvolver();
    try { conv.normalize = true; } catch (e) { }
    const ir = v2Impulse(ctx); if (ir) conv.buffer = ir;
    const out = ctx.createGain(); out.gain.value = 0;
    const analyser = ctx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.35;
    const abuf = new Uint8Array(analyser.fftSize);
    const tap = ctx.createGain(); tap.gain.value = 0;   // keeps the analyser pulled by the graph without audible output
    // remote stream only -> destination (no path back into the mic stream, no feedback loop)
    src.connect(lp);
    lp.connect(dry); dry.connect(out);
    lp.connect(wet); wet.connect(conv); conv.connect(out);
    out.connect(ctx.destination);
    src.connect(analyser); analyser.connect(tap); tap.connect(ctx.destination);   // level tap for the speaking indicator
    V2.graphs.set(id, { ctx: ctx, src: src, lp: lp, dry: dry, wet: wet, conv: conv, out: out, analyser: analyser, abuf: abuf, tap: tap });
    V2.ctx = ctx;
    const a = MP.voice.audios.get(id);
    if (a && a.audio) { try { a.audio.volume = 0; } catch (e) { } }
    return V2.graphs.get(id);
  } catch (e) {
    v2DestroyGraph(id);
    return null;
  }
}

/* ---------- acoustics + speaking computation (no per-frame allocations) ---------- */
function v2ApplyAudio(id, st, immediate) {
  const a = MP.voice.audios.get(id); if (!a) return;
  const g = V2.graphs.get(id);
  if (g) {
    const t = g.ctx.currentTime;
    try {
      if (immediate) {
        g.lp.frequency.value = st.cutTarget;
        g.wet.gain.value = st.wet;
        g.dry.gain.value = 1 - st.wet * 0.55;
        g.out.gain.value = st.vol;
      } else {
        g.lp.frequency.setTargetAtTime(st.cutTarget, t, 0.09);
        g.wet.gain.setTargetAtTime(st.wet, t, 0.12);
        g.dry.gain.setTargetAtTime(1 - st.wet * 0.55, t, 0.12);
        g.out.gain.setTargetAtTime(st.vol, t, 0.07);
      }
    } catch (e) { }
    if (a.audio && a.audio.volume !== 0) { try { a.audio.volume = 0; } catch (e) { } }
  } else if (a.audio) {
    try { a.audio.volume = st.vol; } catch (e) { }   // fallback: plain <audio> element volume
  }
}
function v2UpdateSpeaking(id, a, st) {
  const g = V2.graphs.get(id);
  let level = -1;
  if (g && g.analyser && g.abuf) {
    try {
      g.analyser.getByteTimeDomainData(g.abuf);
      const buf = g.abuf; let sum = 0;
      for (let i = 0; i < buf.length; i++) { const d = (buf[i] - 128) * 0.0078125; sum += d * d; }
      level = Math.sqrt(sum / buf.length);
    } catch (e) { level = -1; }
  }
  st.level = level;
  const okRemote = MP.remotes.has(id) && !!a.stream;
  const announced = okRemote && (V2.announce.has(id) || !!a.stream);
  st.announced = V2.announce.has(id);
  const talkPres = (V2.talkUntil.get(id) || 0) > V2.clock;
  let speaking = false;
  if (okRemote) {
    if (talkPres) speaking = true;
    else if (announced && level > 0.028) speaking = true;
  }
  if (speaking) V2.speaking.add(id); else V2.speaking.delete(id);
  return speaking;
}
function v2UpdateOne(id, immediate) {
  const a = MP.voice.audios.get(id); if (!a) return null;
  let st = V2.state.get(id);
  if (!st) {
    st = { id: id, dist: 99, vol: 0, cutTarget: V2_CUT_OPEN, wet: 0.12, speakerRoom: 'outside', doorOpen: false, lastCalc: -1, level: -1, announced: false };
    V2.state.set(id, st);
  }
  const r = MP.remotes.get(id);
  let vol = 0, dist = 99, sr = 'outside';
  if (r && r.cur) {
    const dx = r.cur.x - player.x, dy = r.cur.y - player.y, dz = r.cur.z - player.z;
    dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    let v = (V2_FAR - dist) / (V2_FAR - V2_NEAR);
    if (v < 0) v = 0; else if (v > 1) v = 1;
    vol = v * v * (3 - 2 * v) * 0.9;
    sr = roomOf(r.cur.x, r.cur.z);
  }
  const lr = V2.listenerRoom || 'bedroom';
  const wet = V2_WET[lr] === undefined ? 0.12 : V2_WET[lr];
  st.dist = dist; st.vol = vol; st.speakerRoom = sr;
  st.cutTarget = v2CutoffTarget(lr, sr);
  st.wet = wet; st.doorOpen = DOOR.k > 0.5; st.lastCalc = V2.clock;
  v2ApplyAudio(id, st, immediate);
  v2UpdateSpeaking(id, a, st);
  return st;
}

/* ---------- per-remote indicator sprites (created once, toggled) ---------- */
function v2EnsureSprites(r) {
  if (!r || r.v2speak || !r.char) return;
  const sp = new THREE.Sprite(V2.speakMat);
  sp.position.set(0, 2.28, 0); sp.scale.set(0.15, 0.15, 1); sp.visible = false;
  r.char.add(sp); r.v2speak = sp;
  const ty = new THREE.Sprite(V2.typingMat);
  ty.position.set(0, 2.28, 0); ty.scale.set(0.46, 0.23, 1); ty.visible = false;
  r.char.add(ty); r.v2typing = ty;
}
function v2TickAudio(a, id) { v2UpdateOne(id, false); }
function v2TickSprites(r, id) {
  if (!r || !r.char) return;
  if (!r.v2speak) v2EnsureSprites(r);
  const speaking = V2.speaking.has(id);
  const tUntil = V2.typingUntil.get(id) || 0;
  const typing = !speaking && tUntil > V2.clock;
  if (r.v2speak && r.v2speak.visible !== speaking) r.v2speak.visible = speaking;
  if (r.v2typing && r.v2typing.visible !== typing) r.v2typing.visible = typing;
  if (!r.v2speak) return;
}
function v2TrackRemote(r, id) {
  if (!V2.prevIds.has(id)) {
    V2.prevIds.add(id);
    const nm = (r && r.name) || 'Player';
    V2.prevNames.set(id, nm);
    v2LogSystem(nm + ' joined');
    if (typeof sfx === 'function') { try { sfx('ui', 0.5); } catch (e) { } }
  } else if (r && r.name && V2.prevNames.get(id) !== r.name) {
    V2.prevNames.set(id, r.name);
  }
}
function v2CheckRemoved(id, sameId, set) {
  if (MP.remotes.has(id)) return;
  const nm = V2.prevNames.get(id) || 'Player';
  set.delete(id);
  V2.prevNames.delete(id);
  V2.speaking.delete(id);
  V2.talkUntil.delete(id);
  V2.typingUntil.delete(id);
  V2.announce.delete(id);
  v2LogSystem(nm + ' left');
  if (typeof sfx === 'function') { try { sfx('ui', 0.45); } catch (e) { } }
}

/* ---------- 10 Hz presence / acoustics / join-leave tick ---------- */
function v2Tick() {
  const now = V2.clock;
  V2.listenerRoom = roomOf(player.x, player.z);
  V2.doorK = DOOR.k;
  const netNow = mpNetActive();
  if (EW.open && EW.netWas && !netNow) v2WheelClose();
  EW.netWas = netNow;
  if (MP.voice.audios.size) MP.voice.audios.forEach(v2TickAudio);

  // typing presence: broadcast while the chat input is focused (throttled ~1.5 s)
  const chatEl = V2.chatEl || (V2.chatEl = document.getElementById('mp-chat'));
  const focused = !!chatEl && document.activeElement === chatEl;
  const net = mpNetActive() && !!MP.myId;
  if (focused && net) {
    V2.sel = true;
    if (now - V2.lastTypeSent >= 1.5) { V2.lastTypeSent = now; V2.sentTyping = true; v2SendMsg({ t: 'presence', i: MP.myId, typing: 1 }); }
  } else if (V2.sentTyping || (V2.sel && !focused)) {
    V2.sel = false; V2.sentTyping = false; V2.lastTypeSent = now;
    if (net) v2SendMsg({ t: 'presence', i: MP.myId, typing: 0 });
  }

  // push-to-talk presence refresh (covers long holds; release is sent immediately by voiceApplyTalk)
  if (MP.voice.talking && net) {
    if (now - V2.lastTalkSent >= 0.8) { V2.lastTalkSent = now; V2.sentTalk = true; v2SendMsg({ t: 'presence', i: MP.myId, talk: 1 }); }
  } else if (V2.sentTalk) {
    V2.sentTalk = false; V2.lastTalkSent = now;
    if (net) v2SendMsg({ t: 'presence', i: MP.myId, talk: 0 });
  }

  // join / leave detection from MP.remotes
  if (MP.remotes.size) MP.remotes.forEach(v2TrackRemote);
  if (V2.prevIds.size) V2.prevIds.forEach(v2CheckRemoved);

  // sprite visibility + expiry of typing indicators
  if (MP.remotes.size) MP.remotes.forEach(v2TickSprites);
  if (V2.typingUntil.size) V2.typingUntil.forEach(v2ExpireTyping);
  if (V2.talkUntil.size) V2.talkUntil.forEach(v2ExpireTalk);
}
function v2ExpireTyping(until, id) {
  if (until <= V2.clock) {
    V2.typingUntil.delete(id);
    const r = MP.remotes.get(id);
    if (r && r.v2typing) r.v2typing.visible = false;
  }
}
function v2ExpireTalk(until, id) {
  if (until <= V2.clock) V2.talkUntil.delete(id);
}

/* ---------- procedural gesture poses (override the resting pose for the active emote) ---------- */
function v2GesturePose(P, id, t, dur) {
  if (!P) return;
  let u = dur > 0 ? t / dur : 1;
  if (u < 0) u = 0; else if (u > 1) u = 1;
  const env = Math.min(1, u * 6) * Math.min(1, (1 - u) * 4);
  if (env <= 0) return;
  switch (id) {
    case 'wave': {
      const sw = Math.sin(t * 13);
      P.armR.rotation.z = -0.10 - (1.9 + 0.26 * sw) * env;
      P.armR.rotation.x = 0.05 - 0.15 * env;
      P.forearmR.rotation.x = 0.26 + (0.55 + 0.35 * sw) * env;
      P.armL.rotation.z = 0.10 + 0.12 * env;
      P.torso.rotation.y = 0.06 * sw * env;
      P.head.rotation.y = 0.10 * env;
      break;
    }
    case 'laugh': {
      const sw = Math.sin(t * 19);
      P.torso.rotation.x = 0.10 + 0.09 * sw * env;
      P.torso.rotation.y = 0.03 * sw * env;
      P.head.rotation.x = -0.10 - 0.10 * sw * env;
      P.armL.rotation.x = 0.05 + 0.35 * env; P.armR.rotation.x = 0.05 + 0.35 * env;
      P.armL.rotation.z = 0.10 - 0.26 * env; P.armR.rotation.z = -0.10 + 0.26 * env;
      P.forearmL.rotation.x = 0.26 + 1.05 * env; P.forearmR.rotation.x = 0.26 + 1.05 * env;
      P.kneeL.rotation.x = -0.05 - 0.18 * Math.abs(sw) * env;
      P.kneeR.rotation.x = -0.05 - 0.18 * Math.abs(sw) * env;
      break;
    }
    case 'taunt': {
      const sw = Math.sin(t * 9);
      P.armL.rotation.x = 0.05 + 0.72 * env; P.armR.rotation.x = 0.05 + 0.72 * env;
      P.armL.rotation.z = 0.10 + 0.55 * env; P.armR.rotation.z = -0.10 - 0.55 * env;
      P.forearmL.rotation.x = 0.26 + 1.35 * env; P.forearmR.rotation.x = 0.26 + 1.35 * env;
      P.torso.rotation.x = -0.10 * env + 0.03 * sw * env;
      P.head.rotation.x = -0.08 * env + 0.05 * sw * env;
      P.head.rotation.y = 0.12 * sw * env;
      break;
    }
    case 'dance': {
      const ph = t * 10, s = Math.sin(ph), c = Math.cos(ph);
      P.torso.rotation.y = 0.32 * s * env;
      P.torso.rotation.x = 0.04 + 0.05 * Math.abs(s) * env;
      P.armL.rotation.z = 0.10 + (0.78 + 0.45 * s) * env;
      P.armR.rotation.z = -0.10 - (0.78 - 0.45 * s) * env;
      P.armL.rotation.x = 0.05 - 0.35 * c * env;
      P.armR.rotation.x = 0.05 + 0.35 * c * env;
      P.forearmL.rotation.x = 0.26 + (0.70 + 0.40 * s) * env;
      P.forearmR.rotation.x = 0.26 + (0.70 - 0.40 * s) * env;
      P.legL.rotation.x = 0.02 + 0.18 * s * env;
      P.legR.rotation.x = 0.02 - 0.18 * s * env;
      P.kneeL.rotation.x = -0.05 - 0.25 * Math.max(0, s) * env;
      P.kneeR.rotation.x = -0.05 - 0.25 * Math.max(0, -s) * env;
      P.head.rotation.y = 0.15 * s * env;
      break;
    }
    case 'point': {
      const sw = Math.sin(t * 15);
      P.armR.rotation.x = 0.05 + (1.38 + 0.06 * sw) * env;
      P.armR.rotation.z = -0.10 - 0.02 * env;
      P.forearmR.rotation.x = 0.26 - 0.20 * env;
      P.armL.rotation.z = 0.10 + 0.18 * env;
      P.torso.rotation.y = -0.14 * env;
      P.head.rotation.x = -0.04 * env;
      break;
    }
    case 'gg': {
      const sw = Math.sin(t * 15);
      P.armL.rotation.x = 0.05 + 0.95 * env; P.armR.rotation.x = 0.05 + 0.95 * env;
      P.armL.rotation.z = 0.10 - 0.33 * env; P.armR.rotation.z = -0.10 + 0.33 * env;
      P.forearmL.rotation.x = 0.26 + (0.92 + 0.18 * sw) * env;
      P.forearmR.rotation.x = 0.26 + (0.92 - 0.18 * sw) * env;
      P.torso.rotation.x = 0.05 * env;
      P.head.rotation.x = 0.04 * env;
      break;
    }
    default: break;
  }
}
function v2AnimateRemote(r, id) {
  if (!r) return;
  if (r.v2em) {
    const em = r.v2em; em.t += V2.frameDt;
    const P = r.char && r.char.userData && r.char.userData.parts;
    if (r.dead || em.t >= em.dur || !P) r.v2em = null;
    else v2GesturePose(P, em.id, em.t, em.dur);
  }
  if (r.v2speak && r.v2speak.visible) {
    const s = 0.15 + 0.035 * Math.sin(V2.clock * 9);
    if (Math.abs(r.v2speak.scale.x - s) > 0.004) r.v2speak.scale.set(s, s, 1);
  }
}

/* ================== WRAPPERS around part_05 / part_07 functions ================== */
const _v2OrigUpdateAudio = voiceUpdateAudio;
const _v2OrigVoiceAttach = voiceAttach;
const _v2OrigVoiceRemoveAudio = voiceRemoveAudio;
const _v2OrigApplyTalk = voiceApplyTalk;
const _v2OrigMpOnData = mpOnData;
const _v2OrigHandleExtraMsg = handleExtraMsg;
const _v2OrigMpRemoveRemote = mpRemoveRemote;

// Called every frame by part_05's hook and from hookVoiceAttach; throttle to ~10 Hz here.
voiceUpdateAudio = function (id) {
  const a = MP.voice.audios.get(id); if (!a) return;
  const st = V2.state.get(id);
  if (!st) { v2UpdateOne(id, true); return; }
  if (V2.clock - st.lastCalc < 0.09) return;
  v2UpdateOne(id, false);
};

voiceAttach = function (id, stream) {
  _v2OrigVoiceAttach(id, stream);
  const a = MP.voice.audios.get(id);
  if (!a) return;
  v2BuildGraph(id, stream || a.stream);
  v2UpdateOne(id, true);
};

voiceRemoveAudio = function (id) {
  v2DestroyGraph(id);
  V2.state.delete(id);
  V2.speaking.delete(id);
  V2.talkUntil.delete(id);
  V2.typingUntil.delete(id);
  V2.announce.delete(id);
  return _v2OrigVoiceRemoveAudio(id);
};

// Immediate push-to-talk presence on change (B key down/up, TALK button, enable/disable)
voiceApplyTalk = function () {
  const r = _v2OrigApplyTalk.apply(this, arguments);
  if (mpNetActive() && MP.myId) {
    const t = MP.voice.talking ? 1 : 0;
    if (V2.sentTalkState !== t) {
      V2.sentTalkState = t; V2.sentTalk = !!t; V2.lastTalkSent = V2.clock;
      v2SendMsg({ t: 'presence', i: MP.myId, talk: t });
    }
  }
  return r;
};

// Listen for the existing {t:'voice', on:1/0} announce messages
mpOnData = function (d, c) {
  if (d && typeof d === 'object' && d.t === 'voice') {
    const id = d.i || (c && c.peer);
    if (id) { if (d.on) V2.announce.add(id); else V2.announce.delete(id); }
  }
  return _v2OrigMpOnData(d, c);
};

// Extra relayed message types: emote + presence
handleExtraMsg = function (d) {
  if (d && typeof d === 'object') {
    if (d.t === 'emote') { v2HandleEmoteMsg(d); return true; }
    if (d.t === 'presence') { v2HandlePresenceMsg(d); return true; }
  }
  return _v2OrigHandleExtraMsg(d);
};

mpRemoveRemote = function (id) {
  V2.speaking.delete(id); V2.talkUntil.delete(id); V2.typingUntil.delete(id); V2.announce.delete(id);
  v2DestroyGraph(id); V2.state.delete(id);
  return _v2OrigMpRemoveRemote(id);
};

/* ================== PER-FRAME HOOK (pushed last, runs after part_05's posing hook) ================== */
window.__gesture = { active: false, id: '', phase: 0 };
window.__emote = { id: '', t: 0, dur: 0, active: false };

frameHooks.push(function v2Frame(dt) {
  V2.clock += dt;
  V2.frameDt = dt;

  // local gesture timer -> window.__emote / window.__gesture
  const le = V2.localEmote;
  if (le && le.active) {
    le.t += dt;
    if (le.t >= le.dur) { le.t = le.dur; le.active = false; V2.localEmote = null; }
    window.__gesture.active = le.active;
    window.__gesture.id = le.id;
    window.__gesture.phase = le.dur > 0 ? Math.min(1, le.t / le.dur) : 1;
  }

  // local avatar gesture pose (third-person body; first person is the view model only)
  if (le && le.active && thirdPerson && selfBodyReady && selfBody.visible && selfBody.userData && selfBody.userData.parts) {
    v2GesturePose(selfBody.userData.parts, le.id, le.t, le.dur);
  }

  // remote emote animations + speaking sprite pulse
  if (MP.remotes.size) MP.remotes.forEach(v2AnimateRemote);

  // throttled ~10 Hz updates (acoustics, presence, join/leave, sprites)
  V2.acc += dt;
  if (V2.acc >= 0.1) { V2.acc = 0; v2Tick(); }
});

/* ================== DEBUG / TEST API ================== */
function v2Acoustics() {
  const list = [];
  V2.state.forEach(function (st, id) {
    list.push({
      id: id, room: st.speakerRoom, dist: +st.dist.toFixed(2), vol: +st.vol.toFixed(3),
      cutoff: Math.round(st.cutTarget), wet: st.wet, graph: V2.graphs.has(id),
      level: st.level < 0 ? -1 : +st.level.toFixed(3), speaking: V2.speaking.has(id), announced: !!st.announced
    });
  });
  return {
    listenerRoom: V2.listenerRoom, doorOpen: DOOR.open, doorK: +DOOR.k.toFixed(3),
    audioContext: !!V2.ctx, graphs: V2.graphs.size, audios: list
  };
}
function v2State() {
  const ac = v2Acoustics();
  const typing = [];
  V2.typingUntil.forEach(function (until, id) { if (until > V2.clock) typing.push(id); });
  const speaking = [];
  V2.speaking.forEach(function (id) { speaking.push(id); });
  const le = V2.localEmote;
  ac.speaking = speaking;
  ac.typing = typing;
  ac.localTalking = !!MP.voice.talking;
  ac.voiceEnabled = !!MP.voice.enabled;
  ac.remotes = V2.prevIds.size;
  ac.emotes = V2_EMOTES.length;
  ac.gesture = { active: !!window.__gesture.active, id: window.__gesture.id, phase: window.__gesture.phase };
  ac.emote = le ? { id: le.id, t: +le.t.toFixed(2), dur: le.dur, active: le.active } : null;
  ac.wheel = { open: EW.open, hot: EW.hot, id: EW.hot >= 0 ? V2_EMOTES[EW.hot].id : '', last: EW.lastId };
  ac.announce = []; V2.announce.forEach(function (id) { ac.announce.push(id); });
  return ac;
}

window.__voice2 = {
  roomOf: roomOf,
  cutoffTarget: v2CutoffTarget,
  params: { NEAR: V2_NEAR, FAR: V2_FAR, CUT_OPEN: V2_CUT_OPEN, CUT_MUFFLED: V2_CUT_MUFFLED, IR_SECONDS: V2_IR_SECONDS, WET: V2_WET, TYPING_TIMEOUT: 2.5, TALK_TIMEOUT: 1.7, TYPE_INTERVAL: 1.5 },
  speaking: V2.speaking,
  emote: v2Emote,
  emotes: V2_EMOTES,
  acoustics: v2Acoustics,
  state: v2State,
  log: v2LogSystem
};

/* emote wheel test API: open()/close()/toggle(), state() snapshot, commit(index) */
window.__emoteWheel = {
  open: v2WheelOpen,
  close: v2WheelClose,
  toggle: v2WheelToggle,
  commit: v2WheelCommit,
  state: function () {
    return {
      open: EW.open, hot: EW.hot, index: EW.hot,
      id: EW.open && EW.hot >= 0 ? V2_EMOTES[EW.hot].id : '',
      count: V2_EMOTES.length, last: EW.lastId,
      cooldown: Math.max(0, +(EW.lastAt + EW.cd - ewNow()).toFixed(2)),
      keyHeld: EW.keyHeld
    };
  }
};
