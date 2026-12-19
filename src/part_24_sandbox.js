/* ================= PART 24 · SANDBOX FREEMODE UX =================
   - The ROOM/SOCIAL menu panel (#mp) is COLLAPSED by default; a small handle on the left edge opens it.
   - Hold ALT (desktop) to release the mouse cursor (pointer lock exits, no "Click to resume" overlay);
     clicking the handle / pressing TAB toggles the menu; releasing ALT re-locks the game.
   - TAB also toggles the menu panel.
   - Free-roam sandbox is always active (attacks allowed everywhere; 1v1 match is opt-in).
   - No R reset key / hint (removed from part_03 + hint bar cleaned here). */
(() => {
  'use strict';
  /* ---- clean the R reset hint (part_01 markup builds the hint bar) ---- */
  try {
    document.querySelectorAll('#hint span').forEach(s => { if (/\breset\b/i.test(s.textContent || '')) s.remove(); });
  } catch (e) { }

  const Sbx = { open: false, cursor: false };
  window.__sbx = Sbx;
  window.__sbxCursor = false;

  /* ---- menu handle + panel collapse ---- */
  const mp = document.getElementById('mp');
  let handle = null;
  function buildHandle() {
    handle = document.createElement('button');
    handle.id = 'sbx-menu';
    handle.type = 'button';
    handle.title = 'Open the room menu (hold Alt for cursor, or press Tab)';
    handle.textContent = '☰ MENU';
    handle.addEventListener('click', (e) => { e.stopPropagation(); try { if (window.__theOne && window.__theOne.locked && window.__theOne.locked()) return; } catch (er) { } toggleMenu(); });
    handle.addEventListener('mousedown', (e) => e.stopPropagation());
    document.body.appendChild(handle);
  }
  function applyCollapsed() {
    document.body.classList.toggle('sbx-menu-open', Sbx.open);
    if (handle) handle.textContent = Sbx.open ? '✕ MENU' : '☰ MENU';
  }
  function setMenu(open) {
    Sbx.open = !!open;
    applyCollapsed();
  }
  function toggleMenu() { setMenu(!Sbx.open); if (Sbx.open) cursorOn(); else cursorOff(); }

  /* ---- cursor unlock while ALT held / menu open ---- */
  function relock() {
    if (IS_MOBILE) return;
    if (!playing) return;
    if (typeof QS !== 'undefined' && QS.get && QS.get('nolock') === '1') return;
    try {
      const el = renderer.domElement;
      if (document.pointerLockElement !== el && el.requestPointerLock) {
        const p = el.requestPointerLock();
        if (p && p.catch) p.catch(() => { });
      }
    } catch (e) { }
  }
  function cursorOn() {
    if (Sbx.cursor) return;
    Sbx.cursor = true; window.__sbxCursor = true;
    document.body.classList.add('sbx-cursor');
    try { if (document.activeElement && document.activeElement.blur) { } } catch (e) { }
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { }
  }
  function cursorOff() {
    if (!Sbx.cursor) return;
    Sbx.cursor = false; window.__sbxCursor = false;
    document.body.classList.remove('sbx-cursor');
    relock();
  }

  buildHandle();
  setMenu(false);
  /* on mobile open by default? keep collapsed; the PLAYERS button also opens the panel (adds sbx-menu-open) */
  try {
    const mbtn = document.getElementById('m-lobby-btn');
    if (mbtn) mbtn.addEventListener('click', () => { setTimeout(() => { Sbx.open = document.body.classList.contains('mp-open') || !document.body.classList.contains('sbx-menu-open'); applyCollapsed(); }, 0); });
  } catch (e) { }

  /* ---- keyboard: Alt = cursor (hold), Tab = toggle menu ---- */
  window.addEventListener('keydown', (e) => {
    try {
      if (window.__adminOpen && window.__adminOpen()) {
        if (e.key === 'Alt' || e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); }
        return;
      }
    } catch (er) { }
    // the final boss locks the player in: no room menu, no cursor release, no pause/options shortcuts until he is beaten
    try {
      if (window.__theOne && window.__theOne.locked && window.__theOne.locked()) {
        if (e.key === 'Alt' || e.code === 'Tab' || e.code === 'Escape' || e.code === 'KeyP' || e.code === 'KeyO' || e.code === 'KeyM' || e.code === 'AltLeft' || e.code === 'AltRight') { e.preventDefault(); e.stopImmediatePropagation(); }
        return;
      }
    } catch (er) { }
    const tgt = e.target;
    const typing = tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.isContentEditable);
    if (e.key === 'Alt' && !e.repeat && !IS_MOBILE) {
      if (!typing) { e.preventDefault(); cursorOn(); }
      return;
    }
    if (e.code === 'Tab' && !e.repeat) {
      if (typing) return;
      e.preventDefault(); e.stopPropagation();
      toggleMenu();
      return;
    }
    if (e.code === 'Escape' && Sbx.cursor && !IS_MOBILE) {
      setMenu(false); cursorOff();
    }
  }, true);
  window.addEventListener('keyup', (e) => {
    try { if (window.__adminOpen && window.__adminOpen()) { if (e.key === 'Alt') { e.preventDefault(); e.stopImmediatePropagation(); } return; } } catch (er) { }
    try { if (window.__theOne && window.__theOne.locked && window.__theOne.locked()) { e.preventDefault(); e.stopImmediatePropagation(); return; } } catch (er) { }
    if (e.key === 'Alt' && !Sbx.open && !IS_MOBILE) {
      const tgt = e.target;
      const typing = tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.isContentEditable);
      if (!typing) cursorOff();
    }
  }, true);

  /* clicking outside the menu panel closes it (and re-locks) */
  window.addEventListener('mousedown', (e) => {
    if (!Sbx.open) return;
    const path = e.composedPath ? e.composedPath() : [];
    const inside = path.some(n => n && (n.id === 'mp' || n.id === 'sbx-menu'));
    if (!inside && !document.body.classList.contains('modal-open')) { setMenu(false); cursorOff(); }
  }, false);

  /* window blur: release cursor state safely */
  window.addEventListener('blur', () => { if (Sbx.cursor && !Sbx.open) { Sbx.cursor = false; window.__sbxCursor = false; document.body.classList.remove('sbx-cursor'); } });

  window.__sbxApi = { toggleMenu, setMenu, cursorOn, cursorOff, state: () => ({ open: Sbx.open, cursor: Sbx.cursor }) };
})();
