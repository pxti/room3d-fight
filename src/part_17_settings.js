/* ================= PLAYER SETTINGS + LOADING FEEDBACK (sensitivity, FOV, volume/mute, quality, boot screen) ================= */
const SET = {
  KEY: 'room3d-settings',
  v: {
    sens: 1.0, fov: 72, vol: 0.9, muted: false, vibrate: true, lockOn: true, autoQuality: true, qualityLevel: 0, qualityOverride: false,
    ultra: false, ultraManual: false, lockKeys: false, retro: 0.3, dither: true, grade: 'natural'
  },
  open: false, el: null
};
const SET_GRADE_NAMES = ['natural', 'teal-orange', 'warm-golden', 'cold-noir', 'neon-cyber', 'gritty-bleach', 'retro-vhs', 'vivid-arcade', 'horror-green', 'pastel-dream'];
function set17GradeNames() {
  try { if (window.__retro && typeof window.__retro.gradeNames === 'function') { const a = window.__retro.gradeNames(); if (a && a.length) return a; } } catch (e) { }
  return SET_GRADE_NAMES;
}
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
      // explicit user ULTRA+ choice (old configs have no flag -> auto decision allowed on strong GPUs)
      SET.v.ultraManual = !!raw.ultraManual;
      if (typeof raw.lockKeys === 'boolean') SET.v.lockKeys = raw.lockKeys;
      if (typeof raw.retro === 'number' && isFinite(raw.retro)) SET.v.retro = Math.max(0, Math.min(1, raw.retro));
      if (typeof raw.dither === 'boolean') SET.v.dither = raw.dither;
      if (typeof raw.grade === 'string' && set17GradeNames().indexOf(raw.grade) >= 0) SET.v.grade = raw.grade;
    }
  } catch (e) { }
})();
try { if (typeof window !== 'undefined' && window.__fpsguard && window.__fpsguard.setAuto) window.__fpsguard.setAuto(SET.v.autoQuality); } catch (e) { }
function set17Save() { try { localStorage.setItem(SET.KEY, JSON.stringify(SET.v)); } catch (e) { } }
/* push saved retro/dither/grade into the post chain (part_04 loads before this part, so window.__retro exists) */
function set17ApplyRetroAll() {
  try {
    const R = (typeof window !== 'undefined') ? window.__retro : null;
    if (!R) return;
    if (typeof R.setGrade === 'function') R.setGrade(SET.v.grade);
    if (typeof R.set === 'function') R.set({ retro: SET.v.retro, dither: SET.v.dither });
  } catch (e) { }
}
function set17CycleGrade(dir) {
  const names = set17GradeNames();
  let idx = names.indexOf(SET.v.grade);
  if (idx < 0) idx = 0;
  const next = names[(idx + (dir < 0 ? names.length - 1 : 1)) % names.length];
  SET.v.grade = next;
  try { if (window.__retro && typeof window.__retro.setGrade === 'function') window.__retro.setGrade(next); } catch (e) { }
  set17Save();
  if (SET.open && SET.sync) SET.sync();
  set17Notify();
  let label = String(next).replace(/-/g, ' ').toUpperCase();
  try { if (window.__retro && window.__retro.grades && window.__retro.grades[next]) label = window.__retro.grades[next].label; } catch (e) { }
  if (typeof showToast === 'function') showToast('COLOR GRADE · ' + label, false);
  return next;
}
set17ApplyRetroAll();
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
/* Smooth, change-driven master gain: only schedules a short setTargetAtTime when the target, context or
   master node actually changes (the old 0.4s hard .value write clicked and fought other automation). */
let set17AudioCtx = null, set17AudioMaster = null, set17AudioTarget = NaN;
function set17AudioWanted() {
  const v = +SET.v.vol;
  return SET.v.muted ? 0 : Math.max(0, Math.min(1, isFinite(v) ? v : 0.9)) * 0.9;
}
function set17ApplyAudio(force) {
  try {
    if (typeof AUDIO === 'undefined' || !AUDIO || !AUDIO.master || !AUDIO.master.gain) return false;
    const g = AUDIO.master.gain;
    const target = set17AudioWanted();
    const ctx = AUDIO.ctx || null;
    if (!force && ctx === set17AudioCtx && AUDIO.master === set17AudioMaster && target === set17AudioTarget) return true;
    set17AudioCtx = ctx; set17AudioMaster = AUDIO.master; set17AudioTarget = target;
    const now = (ctx && typeof ctx.currentTime === 'number') ? ctx.currentTime : 0;
    if (typeof g.setTargetAtTime === 'function') {
      try { if (typeof g.cancelScheduledValues === 'function') g.cancelScheduledValues(now); } catch (e) { }
      try { if (typeof g.setValueAtTime === 'function') g.setValueAtTime((typeof g.value === 'number' && isFinite(g.value)) ? g.value : target, now); } catch (e) { }
      g.setTargetAtTime(target, now, 0.035);
    } else {
      g.value = target;
    }
    return true;
  } catch (e) { return false; }
}
function set17Notify() {
  try { if (typeof window !== 'undefined' && typeof window.__pcOsRefreshSettings === 'function') window.__pcOsRefreshSettings(); } catch (e) { }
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
        <label class="set-row"><span>RETRO FX · PIXEL + DITHER</span><input type="range" id="set-retro" min="0" max="1" step="0.05"><b id="set-retro-v"></b></label>
        <div class="set-row set-grade-row">
          <span>COLOR GRADE</span>
          <div class="set-grade-ctl">
            <button id="set-grade-prev" class="ghost-btn set-arrow" aria-label="Previous color grade" title="Previous color grade">‹</button>
            <b id="set-grade-name">NATURAL</b>
            <button id="set-grade-next" class="ghost-btn set-arrow" aria-label="Next color grade" title="Next color grade">›</button>
          </div>
        </div>
        <div class="set-row set-btns">
          <button id="set-mute" class="ghost-btn">SOUND ON</button>
          <button id="set-quality" class="ghost-btn">QUALITY · HIGH</button>
          <button id="set-dither" class="ghost-btn">DITHER · ON</button>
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
        <div class="set-note">Sensitivity and FOV apply instantly. Volume / mute (also F8) controls all game audio. Vibration: light haptics on mobile for hits, crits, parries and button taps. Smart Lock: soft camera assist that keeps the opponent framed (also V). Auto Quality: automatically steps resolution, shadows, MSAA, SSAO and bloom down if frame times drop. Quality 1-10 scales pixel ratio, MSAA anti-aliasing (2x at 5-6, 4x at 7+), shadows, bloom, light rays and SSAO ambient occlusion (half-res AO at 6-7, full-res at 8-9, 10 = max raster). Retro FX = low-res pixelation + ordered dither + posterize + lens/wobble (default 0.3, dither on). Color Grade cycles 10 film-grade presets live. O opens the Settings app on the PC.</div>
      </div>
      <div class="modal-foot"><span></span><button class="primary-btn" id="set-done">DONE</button></div>
    </div>`;
  document.body.appendChild(wrap);
  const st = document.createElement('style');
  st.textContent = `.set-card{width:min(520px,94vw);max-height:94vh;padding:14px 16px 12px}
    .set-body{display:flex;flex-direction:column;gap:7px;position:relative;z-index:1}
    .set-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border-radius:8px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.2);font-size:10.5px;letter-spacing:.13em;color:#cfcfcf;font-weight:700}
    .set-row>span{flex:0 0 auto}
    .set-row input[type=range]{flex:1;accent-color:#fff;height:6px;cursor:pointer;background:transparent}
    .set-row b{min-width:48px;text-align:right;color:#fff;font-size:11px;letter-spacing:.02em;padding:3px 8px;border-radius:6px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14)}
    .set-btns{gap:8px;justify-content:flex-start;background:transparent;border:0;padding:0}
    .set-btns button{flex:1;height:36px}
    .set-grade-row{gap:8px}
    .set-grade-ctl{display:flex;align-items:center;gap:8px;flex:1;justify-content:flex-end}
    .set-arrow{height:26px;min-width:32px;flex:0 0 32px;padding:0;font-size:13px;line-height:1}
    #set-grade-name{min-width:124px;text-align:center;color:#fff;font-size:10px;letter-spacing:.12em;cursor:pointer;user-select:none}
    .set-note{font-size:9.5px;line-height:1.38;color:#9a9a9a}
    @media (max-height:700px){
      .set-card{padding:10px 14px 10px}
      .set-body{gap:5px}
      .set-row{padding:6px 10px}
      .set-btns button{height:31px}
      .set-note{display:none}
    }`;
  document.head.appendChild(st);
  SET.el = wrap;
  const q = id => wrap.querySelector(id);
  const sS = q('#set-sens'), sF = q('#set-fov'), sV = q('#set-vol'), sM = q('#set-mute'), sQ = q('#set-quality');
  const sR = q('#set-retro');
  const sync = () => {
    sS.value = SET.v.sens; q('#set-sens-v').textContent = (+SET.v.sens).toFixed(2);
    sF.value = SET.v.fov; q('#set-fov-v').textContent = Math.round(SET.v.fov) + '°';
    sV.value = SET.v.vol; q('#set-vol-v').textContent = Math.round(SET.v.vol * 100) + '%';
    sM.textContent = SET.v.muted ? 'SOUND OFF' : 'SOUND ON';
    sM.style.opacity = SET.v.muted ? '0.65' : '1';
    // retro + dither + color grade (live state from __retro when present so programmatic changes show up too)
    let rv = SET.v.retro, rd = SET.v.dither, rg = SET.v.grade;
    try { if (window.__retro) { if (typeof window.__retro.retro === 'number') rv = window.__retro.retro; if (typeof window.__retro.dither === 'boolean') rd = window.__retro.dither; if (typeof window.__retro.grade === 'string') rg = window.__retro.grade; } } catch (e) { }
    if (sR && document.activeElement !== sR) sR.value = rv;
    q('#set-retro-v').textContent = (+rv).toFixed(2);
    const dEl = q('#set-dither');
    dEl.textContent = 'DITHER · ' + (rd ? 'ON' : 'OFF');
    dEl.style.opacity = rd ? '1' : '0.65';
    const gName = q('#set-grade-name');
    let gLabel = String(rg).replace(/-/g, ' ').toUpperCase();
    try { if (window.__retro && window.__retro.grades && window.__retro.grades[rg]) gLabel = window.__retro.grades[rg].label; } catch (e) { }
    gName.textContent = gLabel;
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
    }
    const mk = document.getElementById('mp-keylock');
    if (mk) {
      mk.textContent = SET.v.lockKeys ? 'KEY LOCK · ON' : 'KEY LOCK · OFF';
      mk.style.opacity = SET.v.lockKeys ? '1' : '0.75';
    }
    const mm = document.getElementById('mp-mute');
    if (mm) {
      mm.textContent = SET.v.muted ? 'SOUND OFF' : 'SOUND ON';
      mm.style.opacity = SET.v.muted ? '0.65' : '1';
    }
  };
  SET.sync = sync;
  sS.addEventListener('input', () => { SET.v.sens = parseFloat(sS.value); set17Save(); sync(); });
  sF.addEventListener('input', () => { SET.v.fov = parseFloat(sF.value); set17Save(); sync(); });
  sV.addEventListener('input', () => { SET.v.vol = parseFloat(sV.value); if (SET.v.muted && SET.v.vol > 0) SET.v.muted = false; set17ApplyAudio(); set17Save(); sync(); });
  sM.addEventListener('click', (e) => { e.stopPropagation(); SET.v.muted = !SET.v.muted; set17ApplyAudio(); set17Save(); sync(); if (typeof showToast === 'function') showToast(SET.v.muted ? 'SOUND MUTED' : 'SOUND ON', false); });
  if (sR) sR.addEventListener('input', () => {
    SET.v.retro = Math.max(0, Math.min(1, parseFloat(sR.value) || 0));
    try { if (window.__retro && typeof window.__retro.set === 'function') window.__retro.set({ retro: SET.v.retro }); } catch (e) { }
    set17Save(); sync();
  });
  q('#set-dither').addEventListener('click', (e) => {
    e.stopPropagation();
    SET.v.dither = !SET.v.dither;
    try { if (window.__retro && typeof window.__retro.set === 'function') window.__retro.set({ dither: SET.v.dither }); } catch (err) { }
    set17Save(); sync();
    if (typeof showToast === 'function') showToast('DITHER · ' + (SET.v.dither ? 'ON' : 'OFF'), false);
  });
  q('#set-grade-prev').addEventListener('click', (e) => { e.stopPropagation(); set17CycleGrade(-1); });
  q('#set-grade-next').addEventListener('click', (e) => { e.stopPropagation(); set17CycleGrade(1); });
  q('#set-grade-name').addEventListener('click', (e) => { e.stopPropagation(); set17CycleGrade(1); });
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
  if (SET.open && SET.sync) SET.sync();
  set17Notify();
}
function set17Ultra(v) {
  SET.v.ultra = v === undefined ? !SET.v.ultra : !!v;
  SET.v.ultraManual = true;   // explicit user choice (ON or OFF) is persisted and respected on later boots
  set17Save();
  let st = { on: SET.v.ultra, fallback: false, reason: '', auto: false, autoEnabled: false };
  if (typeof window !== 'undefined' && window.__ultra) { try { window.__ultra.set(SET.v.ultra); st = window.__ultra.state(); } catch (e) { } }
  if (SET.open && SET.sync) SET.sync();
  set17Notify();
  return st;
}
window.__settingsRefresh = function () {
  if (SET.open && SET.sync) SET.sync();
  set17Notify();
};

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
      SET.v.lockKeys = false; set17Save(); if (SET.open && SET.sync) SET.sync(); set17Notify();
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
  set17Notify();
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
    set17Notify();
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

/* key bindings: O opens the PC OS Settings app (fallback old modal), F8 mute */
addEventListener('keydown', e => {
  if (window.__uiTyping && window.__uiTyping(e)) return;
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
  if (e.code === 'KeyO') {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (document.body.classList.contains('modal-open')) return;
    if (window.__screen && window.__screen.state && window.__screen.state().focus) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (typeof window.__pcOsOpen === 'function') {
      try { if (window.__pcOsOpen('settings')) return; } catch (err) { }
    }
    set17Open();
  } else if (e.code === 'F8') {
    e.stopImmediatePropagation(); e.preventDefault();
    SET.v.muted = !SET.v.muted; set17ApplyAudio(); set17Save();
    if (SET.open && SET.sync) SET.sync();
    set17Notify();
    if (typeof showToast === 'function') showToast(SET.v.muted ? 'SOUND MUTED' : 'SOUND ON', false);
  }
}, true);
addEventListener('keydown', e => { if (SET.open && e.key === 'Escape') { set17Close(); e.stopImmediatePropagation(); } }, true);

/* ROOM panel buttons: mute + key lock only (Settings lives on the PC) */
(function () {
  const linkRow = document.querySelector('#mp-link');
  if (!linkRow) return;
  const row = linkRow.closest('.mp-row');
  if (row) row.insertAdjacentHTML('afterend', '<div class="mp-row"><button id="mp-mute" class="mp-half">SOUND ON</button><button id="mp-keylock" class="mp-half">KEY LOCK · OFF</button></div>');
  const mb = document.getElementById('mp-mute'), mk = document.getElementById('mp-keylock');
  if (mk) {
    if (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) mk.style.display = 'none';
    mk.addEventListener('click', e => { e.stopPropagation(); set17KeyLock(!SET.v.lockKeys); });
  }
  if (mb) {
    if (SET.v.muted) mb.textContent = 'SOUND OFF';
    mb.addEventListener('click', e => {
      e.stopPropagation();
      SET.v.muted = !SET.v.muted; set17ApplyAudio(); set17Save();
      if (SET.open && SET.sync) SET.sync();
      set17Notify();
      if (mb) mb.textContent = SET.v.muted ? 'SOUND OFF' : 'SOUND ON';
      if (typeof showToast === 'function') showToast(SET.v.muted ? 'SOUND MUTED' : 'SOUND ON', false);
    });
  }
  if (mk) mk.textContent = SET.v.lockKeys ? 'KEY LOCK · ON' : 'KEY LOCK · OFF';
})();

/* landing menu Settings button: route to the PC OS Settings app (old modal remains as API/fallback) */
(function () {
  const um = document.getElementById('um-settings');
  if (!um) return;
  um.addEventListener('click', e => {
    if (typeof window.__pcOsOpen !== 'function') return;
    e.preventDefault(); e.stopImmediatePropagation();
    try { window.__pcOsOpen('settings'); } catch (err) { }
  }, true);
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
  state: () => ({ sens: SET.v.sens, fov: SET.v.fov, vol: SET.v.vol, muted: SET.v.muted, vibrate: SET.v.vibrate, lockOn: SET.v.lockOn, autoQuality: SET.v.autoQuality, lockKeys: !!SET.v.lockKeys, qualityLevel: (typeof window !== 'undefined' && window.__qlevel) ? window.__qlevel.level : SET.v.qualityLevel, qualityAuto: (typeof window !== 'undefined' && window.__qlevel) ? window.__qlevel.auto : null, qualityOverride: SET.v.qualityOverride, ultra: SET.v.ultra, ultraManual: SET.v.ultraManual, ultraState: (typeof window !== 'undefined' && window.__ultra) ? window.__ultra.state() : null, retro: (typeof window !== 'undefined' && window.__retro && typeof window.__retro.retro === 'number') ? window.__retro.retro : SET.v.retro, dither: (typeof window !== 'undefined' && window.__retro && typeof window.__retro.dither === 'boolean') ? window.__retro.dither : SET.v.dither, grade: (typeof window !== 'undefined' && window.__retro && typeof window.__retro.grade === 'string') ? window.__retro.grade : SET.v.grade, retroState: (typeof window !== 'undefined' && window.__retro) ? window.__retro.state() : null, open: SET.open, quality: (typeof QUALITY !== 'undefined') ? QUALITY.high : null, msaa: (typeof window !== 'undefined' && window.__post) ? window.__post.msaa : null, ssaoScale: (typeof window !== 'undefined' && window.__post) ? window.__post.ssaoScale : null }),
  haptic, ultra: set17Ultra, keyLock: set17KeyLock, cycleGrade: set17CycleGrade, qualityAuto: set17QualityAuto,
  setQuality: (l) => { SET.v.qualityLevel = Math.max(1, Math.min(10, Math.round(l))); SET.v.qualityOverride = true; set17Save(); if (window.__qlevel && window.__qlevel.set) window.__qlevel.set(SET.v.qualityLevel, true); if (SET.open && SET.sync) SET.sync(); set17Notify(); },
  set: (o) => {
    Object.assign(SET.v, o || {}); set17ApplyAudio(); set17Save();
    if (o && (o.retro !== undefined || o.dither !== undefined || o.grade !== undefined)) set17ApplyRetroAll();
    if (window.__lockon && window.__lockon.refresh) window.__lockon.refresh();
    if (window.__fpsguard && window.__fpsguard.setAuto) window.__fpsguard.setAuto(SET.v.autoQuality);
    if (SET.open && SET.sync) SET.sync();
    set17Notify();
  }
};

/* ULTRA+ boot policy:
   - explicit user choice (ultraManual in SET) is always respected: saved ON or OFF
   - old configs with no explicit choice auto-enable on genuinely strong desktop GPUs (never software/swiftshader/mobile)
   - otherwise keep the legacy behaviour: only re-enable if it was saved ON */
function set17UltraBoot() {
  try {
    const U = (typeof window !== 'undefined') ? window.__ultra : null;
    if (!U) return false;
    // ULTRA+ is a heavy showcase mode: only ever enabled by an explicit user choice in Settings.
    // Older builds auto-enabled it on strong GPUs (3 extra IBL bakes at boot + full-res SSAO/MSAA 4x/god rays),
    // which made loading very long and caused frame stutter; clear any stale auto-enabled save.
    if (!SET.v.ultraManual) {
      if (SET.v.ultra) { SET.v.ultra = false; set17Save(); }
      return false;
    }
    if (SET.v.ultra) { U.set(true, true, false); return !!U.on; }
    return false;
  } catch (e) { }
  return false;
}
set17UltraBoot();
