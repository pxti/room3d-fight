/* ================= PLAYER SETTINGS + LOADING FEEDBACK (sensitivity, FOV, volume/mute, quality, boot screen) ================= */
const SET = {
  KEY: 'room3d-settings',
  v: { sens: 1.0, fov: 72, vol: 0.9, muted: false, vibrate: true, lockOn: true, autoQuality: true, qualityLevel: 0, qualityOverride: false, ultra: false, lockKeys: false },
  open: false, el: null
};
(function () {
  try {
    const raw = JSON.parse(localStorage.getItem(SET.KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (typeof raw.sens === 'number' && isFinite(raw.sens)) SET.v.sens = Math.max(0.35, Math.min(2.2, raw.sens));
      if (typeof raw.fov === 'number' && isFinite(raw.fov)) SET.v.fov = Math.max(58, Math.min(112, raw.fov));
      if (typeof raw.vol === 'number' && isFinite(raw.vol)) SET.v.vol = Math.max(0, Math.min(1, raw.vol));
      SET.v.muted = !!raw.muted;
      if (typeof raw.vibrate === 'boolean') SET.v.vibrate = raw.vibrate;
      if (typeof raw.lockOn === 'boolean') SET.v.lockOn = raw.lockOn;
      if (typeof raw.autoQuality === 'boolean') SET.v.autoQuality = raw.autoQuality;
      if (typeof raw.qualityLevel === 'number' && raw.qualityLevel >= 1 && raw.qualityLevel <= 10) SET.v.qualityLevel = Math.round(raw.qualityLevel);
      SET.v.qualityOverride = !!raw.qualityOverride && SET.v.qualityLevel >= 1;
      SET.v.ultra = !!raw.ultra;
      if (typeof raw.lockKeys === 'boolean') SET.v.lockKeys = raw.lockKeys;
    }
  } catch (e) { }
})();
try { if (typeof window !== 'undefined' && window.__fpsguard && window.__fpsguard.setAuto) window.__fpsguard.setAuto(SET.v.autoQuality); } catch (e) { }
function set17Save() { try { localStorage.setItem(SET.KEY, JSON.stringify(SET.v)); } catch (e) { } }
/* hooks read by part_03 (movement look + camera FOV) */
function sensMul() { try { return SET.v.sens; } catch (e) { return 1; } }
function fovMul() { try { return SET.v.fov / 72; } catch (e) { return 1; } }
/* ---------- haptic feedback (mobile only, light taps; respects the Settings toggle) ---------- */
let set17HapticLast = -99;
const HAPTIC_PAT = { tap: [8], light: [10], medium: [18], strong: [30], double: [12, 45, 12], buzz: [22, 30, 22] };
function haptic(kind) {
  try {
    if (typeof SET === 'undefined' || !SET.v || !SET.v.vibrate) return false;
    if (typeof IS_MOBILE === 'undefined' || !IS_MOBILE) return false;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    const now = performance.now();
    if (now - set17HapticLast < 32) return false;   // debounce bursts (button taps / multi hits)
    set17HapticLast = now;
    return navigator.vibrate(HAPTIC_PAT[kind] || HAPTIC_PAT.tap) !== false;
  } catch (e) { return false; }
}
function set17ApplyAudio() {
  try {
    if (typeof AUDIO !== 'undefined' && AUDIO && AUDIO.master) AUDIO.master.gain.value = SET.v.muted ? 0 : SET.v.vol * 0.9;
  } catch (e) { }
}
function set17ApplyFovNow() {
  try {
    if (typeof camera !== 'undefined' && camera && typeof applyPose === 'function' && !(typeof thirdPerson !== 'undefined' && thirdPerson)) { /* applyPose handles it each frame */ }
  } catch (e) { }
}

function set17BuildModal() {
  if (SET.el) return SET.el;
  const wrap = document.createElement('div');
  wrap.id = 'settings-modal'; wrap.className = 'modal-root hidden';
  wrap.innerHTML = `
    <div class="modal-card set-card">
      <div class="modal-head">
        <div><div class="modal-kicker">OPTIONS</div><div class="modal-title">Settings</div></div>
        <button class="modal-x" id="set-close" aria-label="Close settings">✕</button>
      </div>
      <div class="set-body">
        <label class="set-row"><span>MOUSE SENSITIVITY</span><input type="range" id="set-sens" min="0.35" max="2.2" step="0.05"><b id="set-sens-v"></b></label>
        <label class="set-row"><span>FIELD OF VIEW</span><input type="range" id="set-fov" min="58" max="112" step="1"><b id="set-fov-v"></b></label>
        <label class="set-row"><span>VOLUME</span><input type="range" id="set-vol" min="0" max="1" step="0.05"><b id="set-vol-v"></b></label>
        <label class="set-row"><span>QUALITY · 1-10</span><input type="range" id="set-qlevel" min="1" max="10" step="1"><b id="set-qlevel-v"></b><button id="set-qauto" class="ghost-btn" style="height:26px;padding:0 9px;font-size:8.5px;flex:0 0 auto;min-width:0">AUTO</button></label>
        <div class="set-row set-btns">
          <button id="set-mute" class="ghost-btn">SOUND ON</button>
          <button id="set-quality" class="ghost-btn">QUALITY · HIGH</button>
        </div>
        <div class="set-row set-btns">
          <button id="set-vibe" class="ghost-btn">VIBRATION · ON</button>
          <button id="set-lock" class="ghost-btn">SMART LOCK · ON</button>
          <button id="set-autoq" class="ghost-btn">AUTO QUALITY · ON</button>
        </div>
        <div class="set-row set-btns">
          <button id="set-ultra" class="ghost-btn" style="border-color:rgba(255,255,255,.75)">⚠ ULTRA+ · OFF</button>
          <button id="set-lockkeys" class="ghost-btn">TAB-KEY LOCK · OFF</button>
        </div>
        <div class="set-note">Sensitivity and FOV apply instantly. Volume / mute (also F8) controls all game audio. Vibration: light haptics on mobile for hits, crits, parries and button taps. Smart Lock: soft camera assist that keeps the opponent framed (also V). Auto Quality: steps pixel ratio / shadows down automatically if frame times drop. Quality 1-10 scales pixel ratio, MSAA anti-aliasing (2x at 5-6, 4x at 7+), shadows, bloom and SSAO ambient occlusion (half-res AO at 6-7, full-res at 8-9, 10 = ULTRA+). O opens this panel.</div>
      </div>
      <div class="modal-foot"><span></span><button class="primary-btn" id="set-done">DONE</button></div>
    </div>`;
  document.body.appendChild(wrap);
  const st = document.createElement('style');
  st.textContent = `.set-card{width:min(520px,94vw)}
    .set-body{display:flex;flex-direction:column;gap:10px;position:relative;z-index:1}
    .set-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border-radius:2px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.2);font-size:9.5px;letter-spacing:.15em;color:#cfcfcf;font-weight:700}
    .set-row input[type=range]{flex:1;accent-color:#fff;height:4px;cursor:pointer;background:transparent}
    .set-row b{min-width:44px;text-align:right;color:#fff;font-size:11px;letter-spacing:.02em}
    .set-btns{gap:8px;justify-content:flex-start;background:transparent;border:0;padding:0}
    .set-btns button{flex:1;height:36px}
    .set-note{font-size:10px;line-height:1.45;color:#9a9a9a}`;
  document.head.appendChild(st);
  SET.el = wrap;
  const q = id => wrap.querySelector(id);
  const sS = q('#set-sens'), sF = q('#set-fov'), sV = q('#set-vol'), sM = q('#set-mute'), sQ = q('#set-quality');
  const sync = () => {
    sS.value = SET.v.sens; q('#set-sens-v').textContent = (+SET.v.sens).toFixed(2);
    sF.value = SET.v.fov; q('#set-fov-v').textContent = Math.round(SET.v.fov) + '°';
    sV.value = SET.v.vol; q('#set-vol-v').textContent = Math.round(SET.v.vol * 100) + '%';
    sM.textContent = SET.v.muted ? 'SOUND OFF' : 'SOUND ON';
    sM.style.opacity = SET.v.muted ? '0.65' : '1';
    let hi = true, lvl = 7, autoLvl = 7; try { hi = !!(typeof QUALITY !== 'undefined' && QUALITY.high); } catch (e) { }
    try { if (window.__qlevel) { lvl = window.__qlevel.level; autoLvl = window.__qlevel.auto; } } catch (e) { }
    const qlEl = q('#set-qlevel'); if (qlEl && document.activeElement !== qlEl) qlEl.value = lvl;
    q('#set-qlevel-v').textContent = lvl + '/10' + (SET.v.qualityOverride ? '' : ' · AUTO');
    sQ.textContent = 'AUTO ESTIMATE · ' + autoLvl + '/10';
    sQ.style.opacity = SET.v.qualityOverride ? '0.8' : '1';
    q('#set-vibe').textContent = 'VIBRATION · ' + (SET.v.vibrate ? 'ON' : 'OFF');
    q('#set-vibe').style.opacity = SET.v.vibrate ? '1' : '0.65';
    q('#set-lock').textContent = 'SMART LOCK · ' + (SET.v.lockOn ? 'ON' : 'OFF');
    q('#set-lock').style.opacity = SET.v.lockOn ? '1' : '0.65';
    q('#set-autoq').textContent = 'AUTO QUALITY · ' + (SET.v.autoQuality ? 'ON' : 'OFF');
    q('#set-autoq').style.opacity = SET.v.autoQuality ? '1' : '0.65';
    const uOn = !!(SET.v.ultra && typeof window !== 'undefined' && window.__ultra && window.__ultra.on);
    q('#set-ultra').textContent = uOn ? '⚠ ULTRA+ · ON' : '⚠ ULTRA+ · OFF';
    q('#set-ultra').style.opacity = uOn ? '1' : '0.8';
    q('#set-ultra').style.background = uOn ? '#fff' : '';
    q('#set-ultra').style.color = uOn ? '#000' : '';
    const lk = q('#set-lockkeys');
    if (lk) {
      const onLk = !!SET.v.lockKeys;
      lk.textContent = 'TAB-KEY LOCK · ' + (onLk ? 'ON' : 'OFF');
      lk.style.opacity = onLk ? '1' : '0.65';
      const mk = document.getElementById('mp-keylock');
      if (mk) mk.textContent = onLk ? 'FULLSCREEN · KEY LOCK ON' : 'FULLSCREEN · KEY LOCK OFF';
    }
  };
  SET.sync = sync;
  sS.addEventListener('input', () => { SET.v.sens = parseFloat(sS.value); set17Save(); sync(); });
  sF.addEventListener('input', () => { SET.v.fov = parseFloat(sF.value); set17Save(); sync(); });
  sV.addEventListener('input', () => { SET.v.vol = parseFloat(sV.value); if (SET.v.muted && SET.v.vol > 0) SET.v.muted = false; set17ApplyAudio(); set17Save(); sync(); });
  sM.addEventListener('click', (e) => { e.stopPropagation(); SET.v.muted = !SET.v.muted; set17ApplyAudio(); set17Save(); sync(); if (typeof showToast === 'function') showToast(SET.v.muted ? 'SOUND MUTED' : 'SOUND ON', false); });
  sQ.addEventListener('click', (e) => { e.stopPropagation(); set17QualityAuto(); });
  q('#set-qlevel').addEventListener('input', (e) => {
    SET.v.qualityLevel = Math.max(1, Math.min(10, Math.round(parseFloat(e.target.value))));
    SET.v.qualityOverride = true; set17Save();
    if (window.__qlevel && window.__qlevel.set) window.__qlevel.set(SET.v.qualityLevel, true);
    sync();
  });
  q('#set-qauto').addEventListener('click', (e) => { e.stopPropagation(); set17QualityAuto(); });
  q('#set-vibe').addEventListener('click', (e) => { e.stopPropagation(); SET.v.vibrate = !SET.v.vibrate; set17Save(); sync(); if (SET.v.vibrate) haptic('double'); if (typeof showToast === 'function') showToast('VIBRATION ' + (SET.v.vibrate ? 'ON' : 'OFF'), false); });
  q('#set-lock').addEventListener('click', (e) => { e.stopPropagation(); SET.v.lockOn = !SET.v.lockOn; set17Save(); sync(); if (window.__lockon && window.__lockon.refresh) window.__lockon.refresh(); if (typeof showToast === 'function') showToast('SMART CAMERA LOCK ' + (SET.v.lockOn ? 'ON' : 'OFF'), false); });
  q('#set-autoq').addEventListener('click', (e) => { e.stopPropagation(); SET.v.autoQuality = !SET.v.autoQuality; set17Save(); sync(); if (window.__fpsguard && window.__fpsguard.setAuto) window.__fpsguard.setAuto(SET.v.autoQuality); if (typeof showToast === 'function') showToast('AUTO QUALITY ' + (SET.v.autoQuality ? 'ON' : 'OFF'), false); });
  q('#set-ultra').addEventListener('click', (e) => { e.stopPropagation(); set17Ultra(!SET.v.ultra); });
  q('#set-lockkeys').addEventListener('click', (e) => { e.stopPropagation(); set17KeyLock(!SET.v.lockKeys); });
  q('#set-close').addEventListener('click', set17Close);
  q('#set-done').addEventListener('click', set17Close);
  wrap.addEventListener('pointerdown', e => { if (e.target === wrap) set17Close(); });
  return wrap;
}
function set17Open() {
  const el = set17BuildModal();
  SET.open = true; el.classList.remove('hidden');
  document.body.classList.add('modal-open');
  if (SET.sync) SET.sync();
  if (typeof sfx === 'function') sfx('ui', 0.7);
}
function set17Close() {
  if (!SET.open) return;
  SET.open = false;
  if (SET.el) SET.el.classList.add('hidden');
  if (typeof updateModalClass === 'function') updateModalClass(); else document.body.classList.remove('modal-open');
}
function set17Toggle() { if (SET.open) set17Close(); else set17Open(); }
function set17QualityAuto() {
  SET.v.qualityOverride = false;
  let autoLvl = SET.v.qualityLevel || 7;
  if (window.__qlevel) { try { autoLvl = window.__qlevel.auto; window.__qlevel.set(autoLvl, true); } catch (e) { } }
  SET.v.qualityLevel = autoLvl || 0;
  set17Save();
  if (typeof showToast === 'function') showToast('QUALITY · AUTO ' + (autoLvl || 7) + '/10', false);
  if (SET.sync) SET.sync();
}
function set17Ultra(v) {
  SET.v.ultra = v === undefined ? !SET.v.ultra : !!v; set17Save();
  let st = { on: SET.v.ultra, fallback: false, reason: '' };
  if (typeof window !== 'undefined' && window.__ultra) { try { window.__ultra.set(SET.v.ultra); st = window.__ultra.state(); } catch (e) { } }
  if (SET.open && SET.sync) SET.sync();
  return st;
}
window.__settingsRefresh = function () { if (SET.open && SET.sync) SET.sync(); };

/* ---------- opt-in fullscreen keyboard lock (stops Ctrl+W / Ctrl+T / Ctrl+N closing the tab) ----------
   Browsers only let a page capture these shortcuts through the Keyboard Lock API, and only while the page is
   fullscreen (Chrome/Edge desktop). The toggle requests fullscreen + locks the keys; exiting fullscreen unlocks. */
const KEYLOCK_CODES = ['KeyW', 'KeyT', 'KeyN', 'KeyR', 'F5', 'Tab'];
async function set17KeyLock(on) {
  on = on === undefined ? !SET.v.lockKeys : !!on;
  if (on && (typeof IS_MOBILE !== 'undefined' && IS_MOBILE)) {
    if (typeof showToast === 'function') showToast('KEYBOARD LOCK IS DESKTOP ONLY', false);
    return false;
  }
  if (on) {
    if (!(navigator.keyboard && typeof navigator.keyboard.lock === 'function')) {
      SET.v.lockKeys = false; set17Save(); if (SET.sync) SET.sync();
      if (typeof showToast === 'function') showToast('KEY LOCK NOT SUPPORTED IN THIS BROWSER', false);
      return false;
    }
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      }
    } catch (e) { }
    let ok = false;
    try { await navigator.keyboard.lock(KEYLOCK_CODES); ok = true; } catch (e) { ok = false; }
    SET.v.lockKeys = ok;
    if (typeof showToast === 'function') showToast(ok ? 'CTRL+W / CTRL+T / CTRL+N LOCKED IN FULLSCREEN' : 'KEY LOCK NEEDS FULLSCREEN (PRESS AGAIN)', ok);
  } else {
    try { if (navigator.keyboard && typeof navigator.keyboard.unlock === 'function') navigator.keyboard.unlock(); } catch (e) { }
    try { if (document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen(); } catch (e) { }
    SET.v.lockKeys = false;
    if (typeof showToast === 'function') showToast('KEY LOCK OFF', false);
  }
  set17Save();
  if (SET.open && SET.sync) SET.sync();
  return SET.v.lockKeys;
}
window.addEventListener('keydown', (e) => {
  if (!SET.v.lockKeys || !e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.code === 'KeyW' || e.code === 'KeyT' || e.code === 'KeyN' || e.code === 'KeyR' || e.code === 'F5') {
    e.preventDefault(); e.stopImmediatePropagation();
  }
}, true);
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && SET.v.lockKeys) {
    try { if (navigator.keyboard && typeof navigator.keyboard.unlock === 'function') navigator.keyboard.unlock(); } catch (e) { }
    SET.v.lockKeys = false; set17Save();
    if (SET.open && SET.sync) SET.sync();
  }
});
/* leave-site confirmation while a game is in progress (prevents accidental instant tab close) */
window.addEventListener('beforeunload', (e) => {
  try {
    if (document.body.classList.contains('playing') && !(window.__intentionalLeave)) {
      e.preventDefault(); e.returnValue = '';
      return '';
    }
  } catch (err) { }
});

/* key bindings: O settings, F8 mute */
addEventListener('keydown', e => {
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.code === 'KeyO' && !document.body.classList.contains('modal-open') && !(window.__screen && window.__screen.state && window.__screen.state().focus)) {
    e.stopImmediatePropagation(); e.preventDefault(); set17Open();
  } else if (e.code === 'F8') {
    e.stopImmediatePropagation(); e.preventDefault();
    SET.v.muted = !SET.v.muted; set17ApplyAudio(); set17Save();
    if (SET.open && SET.sync) SET.sync();
    if (typeof showToast === 'function') showToast(SET.v.muted ? 'SOUND MUTED' : 'SOUND ON', false);
  }
}, true);
addEventListener('keydown', e => { if (SET.open && e.key === 'Escape') { set17Close(); e.stopImmediatePropagation(); } }, true);

/* ROOM panel button */
(function () {
  const linkRow = document.querySelector('#mp-link');
  if (!linkRow) return;
  const row = linkRow.closest('.mp-row');
  if (row) row.insertAdjacentHTML('afterend', '<div class="mp-row"><button id="mp-settings" class="mp-half">SETTINGS · O</button><button id="mp-mute" class="mp-half">SOUND</button></div>' +
    '<div class="mp-row"><button id="mp-keylock" class="mp-wide">FULLSCREEN · KEY LOCK OFF</button></div>');
  const sb = document.getElementById('mp-settings'), mb = document.getElementById('mp-mute'), mk = document.getElementById('mp-keylock');
  if (sb) sb.addEventListener('click', e => { e.stopPropagation(); set17Toggle(); });
  if (mk) {
    if (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) mk.style.display = 'none';
    mk.addEventListener('click', e => { e.stopPropagation(); set17KeyLock(!SET.v.lockKeys); });
  }
  if (mb) mb.addEventListener('click', e => { e.stopPropagation(); SET.v.muted = !SET.v.muted; set17ApplyAudio(); set17Save(); if (SET.open && SET.sync) SET.sync(); if (typeof showToast === 'function') showToast(SET.v.muted ? 'SOUND MUTED' : 'SOUND ON', false); });
})();

/* keep master gain in sync once the AudioContext exists; hide the boot screen when the scene is ready */
let set17T = 0, set17BootDone = false;
frameHooks.push((dt) => {
  set17T -= dt;
  if (set17T <= 0) { set17T = 0.4; set17ApplyAudio(); }
  if (!set17BootDone) {
    set17BootDone = true;
    set17HideBoot();
  }
});
function set17HideBoot() {
  const b = document.getElementById('boot');
  if (!b) return;
  b.classList.add('done');
  setTimeout(() => { try { if (b.parentNode) b.parentNode.removeChild(b); } catch (e) { } }, 650);
}
requestAnimationFrame(() => { requestAnimationFrame(() => set17HideBoot()); });

window.__settings = {
  SET, open: set17Open, close: set17Close, toggle: set17Toggle,
  state: () => ({ sens: SET.v.sens, fov: SET.v.fov, vol: SET.v.vol, muted: SET.v.muted, vibrate: SET.v.vibrate, lockOn: SET.v.lockOn, autoQuality: SET.v.autoQuality, qualityLevel: (typeof window !== 'undefined' && window.__qlevel) ? window.__qlevel.level : SET.v.qualityLevel, qualityAuto: (typeof window !== 'undefined' && window.__qlevel) ? window.__qlevel.auto : null, qualityOverride: SET.v.qualityOverride, ultra: SET.v.ultra, ultraState: (typeof window !== 'undefined' && window.__ultra) ? window.__ultra.state() : null, open: SET.open, quality: (typeof QUALITY !== 'undefined') ? QUALITY.high : null, msaa: (typeof window !== 'undefined' && window.__post) ? window.__post.msaa : null, ssaoScale: (typeof window !== 'undefined' && window.__post) ? window.__post.ssaoScale : null }),
  haptic, ultra: set17Ultra, keyLock: set17KeyLock, setQuality: (l) => { SET.v.qualityLevel = Math.max(1, Math.min(10, Math.round(l))); SET.v.qualityOverride = true; set17Save(); if (window.__qlevel && window.__qlevel.set) window.__qlevel.set(SET.v.qualityLevel, true); if (SET.open && SET.sync) SET.sync(); },
  set: (o) => {
    Object.assign(SET.v, o || {}); set17ApplyAudio(); set17Save();
    if (window.__lockon && window.__lockon.refresh) window.__lockon.refresh();
    if (window.__fpsguard && window.__fpsguard.setAuto) window.__fpsguard.setAuto(SET.v.autoQuality);
    if (SET.open && SET.sync) SET.sync();
  }
};

/* restore ULTRA+ if it was left on (OFF by default) */
if (SET.v.ultra) { try { if (window.__ultra) window.__ultra.set(true, true); } catch (e) { } }
