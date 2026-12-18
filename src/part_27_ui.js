/* ================= PART 27 · MENU / UI REWORK =================
   - Turns the start/pause overlay (#overlay, built in part_01) into a real menu: title, one clear
     PLAY / RESUME button, quick buttons (Settings, Customize, Progress, Quality) and a 3-column
     controls guide.
   - Switches the menu between READY (first load) and PAUSED (after pointer lock is lost), and keeps
     the quality button label and the room handle text in sync.
   - Adds "Esc pause / Tab room menu / O options" chips to the in-game hint bar.
   - All buttons either bubble to #overlay (play) or stop propagation and open the right modal.
     Exposes window.__ui27 for tests. */
(() => {
  'use strict';
  const ov = document.getElementById('overlay');
  if (!ov) return;
  const $ = (id) => document.getElementById(id);
  const playBtn = $('um-play'), subEl = $('um-sub');
  const U = { everPlayed: false, paused: false, lastQ: '', lastSbx: '' };

  function labelQuality() {
    const b = $('um-quality'); if (!b) return;
    let q = true; try { q = !!(typeof QUALITY !== 'undefined' && QUALITY.high); } catch (e) { }
    let lvl = ''; try { if (window.__qlevel) lvl = ' · ' + window.__qlevel.level + '/10'; } catch (e) { }
    const txt = 'QUALITY' + lvl;
    if (U.lastQ === txt) return; U.lastQ = txt;
    b.innerHTML = '<i>✦</i> ' + txt + (q ? '' : ' · LOW');
  }
  function syncOverlay() {
    const hidden = ov.classList.contains('hidden');
    if (!playBtn) return;
    if (!hidden) {
      // menu is on screen: show READY on first visit, PAUSED after the player has been in the game
      const paused = U.everPlayed;
      U.paused = paused;
      const wantSub = paused ? 'PAUSED · THE ROOM WAITS' : 'READY TO FIGHT?';
      if (subEl && subEl.textContent !== wantSub) subEl.textContent = wantSub;
      const wantBtn = paused ? '▶ RESUME' : '▶ ENTER THE ROOM';
      // part_03 rewrites .cta text to 'ENTER' on pointer-lock loss, so re-apply the label whenever it differs
      if (playBtn.textContent.trim() !== wantBtn) playBtn.textContent = wantBtn;
    }
    labelQuality();
  }
  function pulse() { syncOverlay(); }

  /* play button: let the click bubble to #overlay (requestPlay is bound there) */
  if (playBtn) {
    playBtn.addEventListener('mousedown', (e) => e.stopPropagation());
    playBtn.addEventListener('click', (e) => { /* bubble to overlay: requestPlay */ });
  }
  function stop(e) { e.stopPropagation(); }
  function wireBtn(id, fn) {
    const b = $(id); if (!b) return;
    b.addEventListener('mousedown', stop);
    b.addEventListener('pointerdown', stop);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      try { fn(); } catch (err) { if (typeof showToast === 'function') showToast('NOT AVAILABLE YET', false); }
      setTimeout(syncOverlay, 0);
    });
  }
  wireBtn('um-settings', () => { if (window.__settings && window.__settings.open) window.__settings.open(); });
  wireBtn('um-customize', () => { if (typeof openCustomizer === 'function') openCustomizer(); else if (window.__customizer && window.__customizer.open) window.__customizer.open(); });
  wireBtn('um-levels', () => {
    if (typeof openLevels === 'function') openLevels();
    else if (window.__levels && window.__levels.open) window.__levels.open();
  });
  wireBtn('um-quality', () => {
    if (typeof applyQuality === 'function') { applyQuality(!(typeof QUALITY !== 'undefined' && QUALITY.high)); U.lastQ = ''; }
  });
  wireBtn('um-bots', () => {
    if (window.__bots && typeof window.__bots.toggle === 'function') window.__bots.toggle();
  });

  /* track "ever played" from the body .playing class; sync labels whenever the overlay/quality/mp changes */
  try {
    new MutationObserver(() => { if (document.body.classList.contains('playing')) U.everPlayed = true; syncOverlay(); })
      .observe(document.body, { attributes: true, attributeFilter: ['class'] });
  } catch (e) { }
  try { new MutationObserver(() => syncOverlay()).observe(ov, { attributes: true, attributeFilter: ['class'] }); } catch (e) { }
  const mpq = $('mp-quality');
  if (mpq) { try { new MutationObserver(() => { U.lastQ = ''; labelQuality(); }).observe(mpq, { childList: true, characterData: true, subtree: true }); } catch (e) { } }

  /* room handle text: clearer label with the TAB key shown through CSS ::after */
  function syncHandle() {
    const h = document.getElementById('sbx-menu'); if (!h) return;
    const open = document.body.classList.contains('sbx-menu-open');
    const want = open ? '✕ CLOSE ROOM MENU' : '☰ ROOM MENU';
    if (h.textContent !== want) h.textContent = want;
    h.title = 'Open or close the room menu (Tab) · hold Alt for the mouse cursor';
  }
  try { new MutationObserver(syncHandle).observe(document.body, { attributes: true, attributeFilter: ['class'] }); } catch (e) { }

  /* mobile controls note (shown only on touch devices via body.mobile CSS) */
  try {
    const menu = document.getElementById('ui-menu');
    if (menu && !menu.querySelector('.um-mobile-note')) {
      const note = document.createElement('div'); note.className = 'um-mobile-note';
      note.textContent = 'TOUCH CONTROLS · LEFT STICK MOVES · SWIPE THE RIGHT SIDE TO LOOK · RIGHT BUTTONS: LIGHT, HEAVY, BLOCK, KICK, ROLL, JUMP';
      menu.appendChild(note);
    }
  } catch (e) { }

  /* in-game hint bar: add the menu / pause / options chips */
  try {
    const hint = document.getElementById('hint');
    if (hint && !hint.querySelector('[data-u27]')) {
      const extra = [['Esc', 'pause'], ['Tab', 'room menu'], ['O', 'options']];
      for (const [k, t] of extra) {
        const s = document.createElement('span'); s.setAttribute('data-u27', '1');
        const b = document.createElement('b'); b.textContent = k; s.appendChild(b); s.appendChild(document.createTextNode(' ' + t));
        hint.appendChild(s);
      }
    }
  } catch (e) { }

  /* mobile room button label is "PLAYERS" — keep it clear */
  try { const mb = document.getElementById('m-lobby-btn'); if (mb) mb.textContent = 'ROOM MENU'; } catch (e) { }

  /* light ticker: catches text updates from other parts (quality button, hint, overlay text) */
  if (typeof frameHooks !== 'undefined' && frameHooks && typeof frameHooks.push === 'function') {
    let acc = 0;
    frameHooks.push((dt) => { acc += dt; if (acc < 0.25) return; acc = 0; syncOverlay(); syncHandle(); });
  }
  syncOverlay(); syncHandle(); labelQuality();

  window.__ui27 = {
    state: () => ({ everPlayed: U.everPlayed, paused: U.paused, overlayHidden: ov.classList.contains('hidden'), play: playBtn ? playBtn.textContent.trim() : '', sub: subEl ? subEl.textContent : '', handle: (document.getElementById('sbx-menu') || {}).textContent || '' }),
    sync: () => { U.lastQ = ''; syncOverlay(); syncHandle(); },
    menu: ov
  };
})();
