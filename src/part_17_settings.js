/* ================= PLAYER SETTINGS + LOADING FEEDBACK (sensitivity, FOV, volume/mute, quality, boot screen) ================= */
const SET = {
  KEY: 'room3d-settings',
  v: { sens: 1.0, fov: 72, vol: 0.9, muted: false },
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
    }
  } catch (e) { }
})();
function set17Save() { try { localStorage.setItem(SET.KEY, JSON.stringify(SET.v)); } catch (e) { } }
/* hooks read by part_03 (movement look + camera FOV) */
function sensMul() { try { return SET.v.sens; } catch (e) { return 1; } }
function fovMul() { try { return SET.v.fov / 72; } catch (e) { return 1; } }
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
        <div class="set-row set-btns">
          <button id="set-mute" class="ghost-btn">SOUND ON</button>
          <button id="set-quality" class="ghost-btn">QUALITY · HIGH</button>
        </div>
        <div class="set-note">Sensitivity and FOV apply instantly. Volume / mute (also F8) controls all game audio. O opens this panel.</div>
      </div>
      <div class="modal-foot"><span></span><button class="primary-btn" id="set-done">DONE</button></div>
    </div>`;
  document.body.appendChild(wrap);
  const st = document.createElement('style');
  st.textContent = `.set-card{width:min(520px,94vw)}
    .set-body{display:flex;flex-direction:column;gap:10px;position:relative;z-index:1}
    .set-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border-radius:11px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.09);font-size:9.5px;letter-spacing:.15em;color:#c9c0d9;font-weight:700}
    .set-row input[type=range]{flex:1;accent-color:#ff7a52;height:4px;cursor:pointer;background:transparent}
    .set-row b{min-width:44px;text-align:right;color:#ffe2c9;font-size:11px;letter-spacing:.02em}
    .set-btns{gap:8px;justify-content:flex-start;background:transparent;border:0;padding:0}
    .set-btns button{flex:1;height:36px}
    .set-note{font-size:10px;line-height:1.45;color:#9188a5}`;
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
    let hi = true; try { hi = !!(typeof QUALITY !== 'undefined' && QUALITY.high); } catch (e) { }
    sQ.textContent = 'QUALITY · ' + (hi ? 'HIGH' : 'LOW');
  };
  SET.sync = sync;
  sS.addEventListener('input', () => { SET.v.sens = parseFloat(sS.value); set17Save(); sync(); });
  sF.addEventListener('input', () => { SET.v.fov = parseFloat(sF.value); set17Save(); sync(); });
  sV.addEventListener('input', () => { SET.v.vol = parseFloat(sV.value); if (SET.v.muted && SET.v.vol > 0) SET.v.muted = false; set17ApplyAudio(); set17Save(); sync(); });
  sM.addEventListener('click', (e) => { e.stopPropagation(); SET.v.muted = !SET.v.muted; set17ApplyAudio(); set17Save(); sync(); if (typeof showToast === 'function') showToast(SET.v.muted ? 'SOUND MUTED' : 'SOUND ON', false); });
  sQ.addEventListener('click', (e) => { e.stopPropagation(); if (typeof applyQuality === 'function') applyQuality(!(typeof QUALITY !== 'undefined' && QUALITY.high)); sync(); });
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
  if (row) row.insertAdjacentHTML('afterend', '<div class="mp-row"><button id="mp-settings" class="mp-half">SETTINGS · O</button><button id="mp-mute" class="mp-half">SOUND</button></div>');
  const sb = document.getElementById('mp-settings'), mb = document.getElementById('mp-mute');
  if (sb) sb.addEventListener('click', e => { e.stopPropagation(); set17Toggle(); });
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
  state: () => ({ sens: SET.v.sens, fov: SET.v.fov, vol: SET.v.vol, muted: SET.v.muted, open: SET.open, quality: (typeof QUALITY !== 'undefined') ? QUALITY.high : null }),
  set: (o) => { Object.assign(SET.v, o || {}); set17ApplyAudio(); set17Save(); if (SET.open && SET.sync) SET.sync(); }
};
