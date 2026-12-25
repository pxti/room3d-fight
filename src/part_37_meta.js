/* PART 37 — ACCOUNT-TIED META: REALITY.ENGINE unlock / UI theme, ROOM desk trophies, encounter hooks */
(() => {
  'use strict';
  const W = window;
  const $d = (s) => document.querySelector(s);
  const CS = (W.__casino && W.__casino.CS) || null;
  const M = (W.__casino && W.__casino.M) || null;
  const TROPHY_IDS = ['d4', 'prophet', 'sim', 'jazzy', 'red'];
  const TROPHY_DEFS = {
    d4: { color: 0x2f7fff, emissive: 0x0a2a6a, name: 'D4N1GX-48' },
    prophet: { color: 0xff8a2a, emissive: 0x5a2400, name: 'THE PROPHET' },
    sim: { color: 0xf2f5fa, emissive: 0x343a45, name: 'SIMULATION' },
    jazzy: { color: 0x35d66b, emissive: 0x0b4020, name: 'JAZZY' },
    red: { color: 0xe2242e, emissive: 0x6a080c, name: 'GLADIATOR' }
  };

  function normMeta(o) {
    o = (o && typeof o === 'object') ? o : {};
    const t = (o.trophies && typeof o.trophies === 'object') ? o.trophies : {};
    const end = (o.ending === 'unplugged' || o.ending === 'antivirus' || o.ending === 'letbe') ? o.ending : '';
    return {
      simDone: !!o.simDone, classicUI: !!o.classicUI,
      trophies: { prophet: !!t.prophet, d4: !!t.d4, sim: !!t.sim, jazzy: !!t.jazzy, red: !!t.red },
      ending: end, star: !!o.star, jazzyWhiteEyes: !!o.jazzyWhiteEyes, resetAt: Math.max(0, Math.round(+o.resetAt || 0))
    };
  }
  function getMeta() {
    if (!M) return normMeta(null);
    if (!M.meta || typeof M.meta !== 'object') M.meta = normMeta(null);
    return normMeta(M.meta);
  }
  function metaMutable() {
    if (!M) return null;
    if (!M.meta || typeof M.meta !== 'object') M.meta = normMeta(null);
    return M.meta;
  }
  function saveMeta() {
    try { if (CS && typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { }
    try { if (CS && CS.api && typeof CS.api.syncState === 'function') CS.api.syncState(); } catch (e) { }
    try {
      if (CS && CS.api && CS.api.enabled && CS.api.enabled() && typeof CS.api.req === 'function') {
        const meta = (typeof CS.casNormMeta === 'function') ? CS.casNormMeta(M.meta) : normMeta(M.meta);
        CS.api.req('POST', '/state', { meta: meta }).catch(() => { });
      }
    } catch (e) { }
  }
  function toast(txt, rare) {
    try { if (typeof showToast === 'function') showToast(txt, !!rare, !!rare); } catch (e) { }
  }
  // antivirus ending = ordinary classic house sim: never re-theme / corrupt even if stale simDone flags linger
  function isReTheme(meta) { return !!(meta.simDone && !meta.classicUI && meta.ending !== 'antivirus'); }
  function allTrophies(meta) { return !!(meta.trophies.d4 && meta.trophies.prophet && meta.trophies.sim && meta.trophies.jazzy && meta.trophies.red); }

  /* ---------------- ROOM desk trophies (account-tied) ---------------- */
  const TROPHY_GROUPS = {}, TROPHY_MATS = {};
  function addPart(g, geo, mat, x, y, z, o) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
    if (o) { if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz; }
    m.castShadow = true; m.receiveShadow = false; (o && o.parent || g).add(m); return m;
  }
  function buildTrophies() {
    let parent = null;
    try { parent = (typeof livingG !== 'undefined' && livingG) ? livingG : null; } catch (e) { parent = null; }
    if (!parent) { try { parent = worldRoot; } catch (e) { parent = scene; } }
    if (!parent) return;
    // five trophies laid out in one neat row along the desk's front-left edge (d4, prophet, sim, jazzy, red)
    const TX = [-0.388, -0.306, -0.224, -0.142, -0.060];
    const TZ = 1.215, TY = 0.7685;
    const baseM = new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.34, metalness: 0.72 });
    for (let i = 0; i < TROPHY_IDS.length; i++) {
      const id = TROPHY_IDS[i], def = TROPHY_DEFS[id];
      const g = new THREE.Group(); g.name = 'deskTrophy_' + id;
      g.position.set(TX[i], TY, TZ); g.rotation.y = 0.38 + (i - 2) * 0.034; g.visible = false;
      const mat = new THREE.MeshStandardMaterial({
        color: def.color, roughness: id === 'sim' ? 0.28 : 0.22, metalness: id === 'sim' ? 0.5 : 0.85,
        emissive: def.emissive, emissiveIntensity: id === 'sim' ? 0.50 : (id === 'red' ? 0.42 : 0.30), envMapIntensity: 1.15
      });
      // stepped plinth
      TROPHY_MATS[id] = { mat: mat, base: mat.emissiveIntensity || 0.3 };
      addPart(g, new THREE.BoxGeometry(0.054, 0.010, 0.054), baseM, 0, 0.005, 0);
      addPart(g, new THREE.BoxGeometry(0.040, 0.008, 0.040), mat, 0, 0.014, 0);
      // stem
      addPart(g, new THREE.CylinderGeometry(0.011, 0.018, 0.024, 12), mat, 0, 0.030, 0);
      // cup
      addPart(g, new THREE.CylinderGeometry(0.030, 0.012, 0.038, 16), mat, 0, 0.061, 0);
      // rim
      addPart(g, new THREE.CylinderGeometry(0.031, 0.031, 0.0045, 16), mat, 0, 0.082, 0);
      // handles
      for (const sx of [-1, 1]) addPart(g, new THREE.TorusGeometry(0.017, 0.0034, 6, 14, Math.PI), mat, sx * 0.032, 0.064, 0, { rz: sx * -Math.PI / 2 });
      // tiny emblem + top stud
      addPart(g, new THREE.SphereGeometry(0.006, 10, 8), mat, 0, 0.086, 0);
      addPart(g, new THREE.SphereGeometry(0.007, 10, 8), mat, 0, 0.030, 0.018);
      if (id === 'red') {
        // gladiator crest: two tiny crossed blades on the cup front + a gold-ish rim band
        const goldM = new THREE.MeshStandardMaterial({ color: 0xffcf5a, roughness: 0.26, metalness: 0.9, emissive: 0x4a2a00, emissiveIntensity: 0.35, envMapIntensity: 1.15 });
        addPart(g, new THREE.BoxGeometry(0.030, 0.0045, 0.004), goldM, 0, 0.070, 0.0265, { rz: 0.62 });
        addPart(g, new THREE.BoxGeometry(0.030, 0.0045, 0.004), goldM, 0, 0.070, 0.0275, { rz: -0.62 });
        addPart(g, new THREE.BoxGeometry(0.008, 0.0055, 0.005), goldM, 0, 0.058, 0.0275);
        addPart(g, new THREE.TorusGeometry(0.0295, 0.0026, 6, 18), goldM, 0, 0.080, 0, { rx: Math.PI / 2 });
      }
      parent.add(g);
      TROPHY_GROUPS[id] = g;
    }
  }
  function applyTrophies(meta) {
    for (let i = 0; i < TROPHY_IDS.length; i++) {
      const id = TROPHY_IDS[i], g = TROPHY_GROUPS[id];
      if (g) g.visible = !!(meta && meta.trophies && meta.trophies[id]);
    }
  }

  /* ---------------- REALITY.ENGINE branding + "boring clean" UI theme ---------------- */
  const ORIG_TITLE = document.title;
  const BRAND_RULES = [
    [/LOADING THE ROOM/gi, 'INITIALIZING REALITY.ENGINE'],
    [/1V1 DEATH BATTLE\s*[·\-–—]\s*BEDROOM ARENA/gi, 'SIMULATION TERMINAL  //  REALITY.ENGINE'],
    [/▶\s*ENTER THE ROOM/gi, 'INITIALIZE REALITY.ENGINE'],
    [/ENTER THE ROOM/gi, 'INITIALIZE REALITY.ENGINE'],
    [/BACK TO THE ROOM/gi, 'RETURN TO ENGINE'],
    [/HOST OR JOIN A FRIEND IN THE ROOM MENU AFTER YOU ENTER/gi, 'PLAYER NODES ARE AVAILABLE FROM THE SYSTEM MENU'],
    [/CLICK ANYWHERE OR PRESS THE BUTTON TO START/gi, 'INITIALIZE ENGINE TO CONTINUE'],
    [/THE LUCKY ROOM/gi, 'REALITY.ENGINE // LUCKY MODULE'],
    [/LUCKY ROOM/gi, 'LUCKY MODULE'],
    [/ROOM MENU/g, 'REALITY.ENGINE // MENU'],
    [/READY TO FIGHT\?/g, 'AWAITING INPUT'],
    [/THE ROOM/g, 'REALITY.ENGINE'],
    [/^ROOM$/g, 'SYSTEM']
  ];
  function transformBrandText(s) {
    if (!s || !/[A-Za-z]/.test(s)) return s;
    let out = s;
    for (let i = 0; i < BRAND_RULES.length; i++) out = out.replace(BRAND_RULES[i][0], BRAND_RULES[i][1]);
    return out;
  }
  const brandSaved = new Map();   // Text node -> { orig, repl }
  let brandBusy = false, brandSched = false;
  const SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CANVAS: 1, OPTION: 1, INPUT: 1 };
  function applyBrandText() {
    if (brandBusy || TXT_GLITCH.active) return;
    const meta = getMeta();
    const reOn = isReTheme(meta);
    brandBusy = true;
    try {
      if (reOn) {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
          acceptNode(n) {
            const p = n.parentNode; if (!p || SKIP_TAGS[p.nodeName]) return NodeFilter.FILTER_REJECT;
            if (p.closest && p.closest('.re-no-brand')) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
          }
        });
        let node;
        while ((node = walker.nextNode())) {
          const cur = node.nodeValue || '';
          if (!cur.trim()) continue;
          const saved = brandSaved.get(node);
          if (saved && saved.repl === cur) continue;          // already transformed
          if (/the room|room menu|lucky room|death battle|bedroom arena|enter the room|ready to fight|loading the room|click anywhere|^\\s*room\\s*$/i.test(cur) || (saved && saved.repl !== cur)) {
            const next = transformBrandText(cur);
            if (next !== cur) { brandSaved.set(node, { orig: cur, repl: next }); node.nodeValue = next; }
            else if (saved) brandSaved.delete(node);
          }
        }
        if (document.title !== 'REALITY.ENGINE') document.title = 'REALITY.ENGINE';
      } else {
        for (const [node, saved] of brandSaved) {
          try { if (node.nodeValue === saved.repl) node.nodeValue = saved.orig; } catch (e) { }
        }
        brandSaved.clear();
        if (ORIG_TITLE && document.title !== ORIG_TITLE) document.title = ORIG_TITLE;
      }
    } catch (e) { }
    brandBusy = false;
  }
  function scheduleBrandText() {
    if (brandSched) return; brandSched = true;
    const run = () => { brandSched = false; applyBrandText(); };
    try { setTimeout(run, 110); } catch (e) { try { requestAnimationFrame(run); } catch (e2) { } }
  }
  let brandObserver = null;
  try {
    brandObserver = new MutationObserver(() => { try { if (isReTheme(getMeta())) scheduleBrandText(); } catch (e) { } });
    brandObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
  } catch (e) { }

  /* injected "boring clean" REALITY.ENGINE theme (fully flat, monochrome, square, sparse) */
  try {
    const st = document.createElement('style'); st.id = 're-theme-style';
    st.textContent = `
body.re-theme *:not(canvas){text-shadow:none!important;box-shadow:none!important;border-radius:0!important;background-image:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;filter:none!important}
body.re-theme{background:#000!important;color:#fff!important}
body.re-theme #ui{color:#fff!important}
body.re-theme #ui::after{background:none!important}
body.re-theme #landing,body.re-theme #loader-screen{background:#000!important;color:#fff!important}
body.re-theme #ld-play{background:rgba(255,255,255,.04)!important;color:#fff!important;border:1px solid rgba(255,255,255,.85)!important;animation:none!important}
body.re-theme #ld-play:hover{background:rgba(255,255,255,.08)!important}
body.re-theme #loader-screen .ls-bar{background:rgba(255,255,255,.08)!important;border:1px solid rgba(255,255,255,.18)!important}
body.re-theme #loader-screen .ls-bar i{background:#fff!important}
body.re-theme #loader-screen .ls-bar i::after{background:linear-gradient(100deg,transparent 20%,rgba(255,255,255,.75) 50%,transparent 80%)!important}
body.re-theme #loader-screen .ls-pct{color:rgba(255,255,255,.68)!important}
body.re-theme #loader-screen .ls-err{color:rgba(255,255,255,.8)!important}
body.re-theme #overlay{background:rgba(0,0,0,.80)!important}
body.re-theme .ui-menu{background:transparent!important;color:#fff!important;border:none!important}
body.re-theme .um-title{background:none!important;color:#fff!important;-webkit-text-fill-color:#fff!important;font-family:Consolas,"Courier New",monospace!important;font-weight:700!important;letter-spacing:.16em!important;font-size:clamp(26px,6.5vw,64px)!important;line-height:1.08!important}
body.re-theme .um-kicker,body.re-theme .um-sub,body.re-theme .um-foot,body.re-theme .um-gh,body.re-theme .um-k,body.re-theme .mp-foot,body.re-theme .um-mobile-note{font-family:Consolas,"Courier New",monospace!important;letter-spacing:.14em!important;color:#bdbdbd!important;text-transform:uppercase}
body.re-theme .um-kicker span{display:none!important}
body.re-theme .um-btn i{display:none!important}
body.re-theme .um-grp,body.re-theme .um-mobile-note{background:rgba(0,0,0,.85)!important;border:1px solid #fff!important;color:#fff!important}
body.re-theme button,body.re-theme input,body.re-theme select,body.re-theme textarea,body.re-theme .um-btn,body.re-theme .cta,body.re-theme .ds-slot{background:#000!important;color:#fff!important;border:1px solid #fff!important;font-family:Consolas,"Courier New",monospace!important;font-weight:700!important;letter-spacing:.07em!important}
body.re-theme button:hover,body.re-theme .um-btn:hover,body.re-theme .cta:hover,body.re-theme button:focus-visible,body.re-theme .ds-slot:hover{background:#fff!important;color:#000!important;outline:none!important;border-color:#fff!important}
body.re-theme #mp,body.re-theme .modal-card,body.re-theme .modal,body.re-theme .cas-modal,body.re-theme .cas-card,body.re-theme .cas-box,body.re-theme [id$="-modal"],body.re-theme #pc-panel,body.re-theme #dbgpanel,body.re-theme #admin-menu,body.re-theme #radial-menu .rp-card,body.re-theme #drug-stash .ds-slot{background:#000!important;color:#fff!important;border:1px solid #fff!important}
body.re-theme .modal-root{background:rgba(0,0,0,.82)!important}
body.re-theme .mp-sec,body.re-theme #mp-social,body.re-theme #cas-wallet,body.re-theme #selfcard,body.re-theme #hint,body.re-theme #minimap,body.re-theme #banner-sub,body.re-theme #toast,body.re-theme #prompt,body.re-theme #prog,body.re-theme .buff,body.re-theme #finishbar,body.re-theme #sbx-menu,body.re-theme #dbg-ghost,body.re-theme #settings-modal .set-row,body.re-theme #pc-panel .pcp-status,body.re-theme #drug-hud .dh-pill,body.re-theme #hpbars .hpc,body.re-theme #subtitle-panel{background:#000!important;border:1px solid #fff!important;color:#fff!important;background-image:none!important}
body.re-theme .cw-money{background:#000!important;color:#fff!important;border:1px solid #fff!important;font-family:Consolas,"Courier New",monospace!important}
body.re-theme #hud .bar i,body.re-theme .bar i,body.re-theme .sc-bar i,body.re-theme .hpbar i,body.re-theme .enbar i,body.re-theme #selfbar,body.re-theme #selfen,body.re-theme #prog .pg-bar i,body.re-theme .cm-prog i,body.re-theme [id$="-fill"],body.re-theme .dh-bar i,body.re-theme .jh-bar i,body.re-theme .bh-bar i,body.re-theme .dh-prt-b i{background:#fff!important;box-shadow:none!important}
body.re-theme .hpbar,body.re-theme .enbar,body.re-theme #prog .pg-bar,body.re-theme .cm-prog{background:rgba(255,255,255,.14)!important;border:1px solid #555!important}
body.re-theme .hpc{border-left:3px solid #fff!important}
body.re-theme .hpc.me{border-color:#fff!important;border-left-color:#fff!important}
body.re-theme #toast.crit{background:#fff!important;color:#000!important;border:2px solid #fff!important}
body.re-theme #cas-wallet .cw-user,body.re-theme .cw-user{color:#bdbdbd!important}
body.re-theme .cas-title::before{content:"REALITY.ENGINE // ";font-weight:700;opacity:.8}
body.re-theme .cas-title,body.re-theme .cas-bal b,body.re-theme #cas-modal b,body.re-theme #dealer-modal .dealer-price,body.re-theme #pc-panel .pcp-kicker,body.re-theme #pc-panel .pcp-status,body.re-theme #pc-panel .pcp-note,body.re-theme #dbgpanel .dbg-title,body.re-theme #dbgpanel #dbg-info,body.re-theme #dbgpanel .dbg-sec,body.re-theme #dbg-ghost,body.re-theme #admin-menu,body.re-theme #admin-menu div,body.re-theme .set-row,body.re-theme .set-row b,body.re-theme .set-note,body.re-theme .modal-kicker,body.re-theme .modal-title,body.re-theme .boom-label,body.re-theme .boom-hint,body.re-theme .boom-status,body.re-theme .rp-kicker,body.re-theme .rp-name,body.re-theme .rp-foot,body.re-theme .ds-slot .ds-count,body.re-theme #jz-hud .jh-name,body.re-theme #jz-hud .jh-num,body.re-theme #jz-scared{color:#fff!important;background:transparent!important;text-shadow:none!important}
body.re-theme #admin-menu,body.re-theme #pc-panel,body.re-theme #dbgpanel,body.re-theme #radial-menu .rp-card,body.re-theme .modal-card,body.re-theme .cas-card,body.re-theme #mp{background:#000!important}
body.re-theme #peta-banner>div:first-child{background:transparent!important;border:none!important;color:#fff!important;text-shadow:none!important}
body.re-theme #peta-banner>div:last-child{background:#000!important;border:1px solid #fff!important;color:#fff!important;text-shadow:none!important}
body.re-theme #drug-hud .dh-pill,body.re-theme #drug-hud .dh-high,body.re-theme #drug-hud .dh-crash{background:#000!important;color:#fff!important;border:1px solid #fff!important}
body.re-theme #dealer-modal .cas-item.dealer{border-color:#fff!important}
body.re-theme .ds-slot:hover .ds-count{color:#000!important}
body.re-theme .custom-select,body.re-theme #lock-btn,body.re-theme #m-lobby-btn,body.re-theme #m-stick,body.re-theme #m-actions button,body.re-theme #m-extra button,body.re-theme #emote-btn,body.re-theme #ew-cancel,body.re-theme #sbx-menu,body.re-theme #admin-toggle,body.re-theme #interact-btn,body.re-theme #dbgpanel .dbg-x,body.re-theme #dbgpanel .dbg-btn{background:#000!important;color:#fff!important;border:1px solid #fff!important}
body.re-theme #emote-btn:hover,body.re-theme #interact-btn:hover,body.re-theme #dbgpanel .dbg-x:hover,body.re-theme #dbgpanel .dbg-btn:hover{background:#fff!important;color:#000!important;border-color:#fff!important}
body.re-theme #m-knob{background:#fff!important;border:1px solid #000!important}
body.re-theme #m-stick,body.re-theme #m-actions button,body.re-theme #m-extra button{background:#000!important;border:1px solid #fff!important;color:#fff!important}
body.re-theme #lock-btn.on,body.re-theme #m-actions button.active,body.re-theme #m-extra button[data-act="use"].ready,body.re-theme.mobile.lobby #m-lobby-btn,body.re-theme.sbx-menu-open:not(.mobile) #sbx-menu,body.re-theme .cas-tabs .cas-btn.on,body.re-theme .rp-btn.primary,body.re-theme .cm-btn{background:#fff!important;color:#000!important;border-color:#fff!important;box-shadow:none!important;outline:none!important;transform:none!important}
body.re-theme #sbx-menu::after{background:rgba(255,255,255,.08)!important;border:1px solid rgba(255,255,255,.35)!important;color:#e0e0e0!important}
body.re-theme .ew-wedge{--c:#fff!important}
body.re-theme .ew-wedge .ew-edge{background:#fff!important}
body.re-theme .ew-wedge .ew-fill,body.re-theme .ew-wedge:nth-child(even) .ew-fill{background:rgba(14,14,14,.86)!important}
body.re-theme .ew-wedge.hot .ew-fill{background:rgba(255,255,255,.24)!important}
body.re-theme #ew-disc{background:radial-gradient(circle at 50% 50%,rgba(0,0,0,.55) 0 34%,rgba(0,0,0,.8) 62%,rgba(0,0,0,.4) 100%)!important}
body.re-theme #crosshair{opacity:.65!important}
body.re-theme .ew-lbl,body.re-theme .ew-cx,body.re-theme .ew-cl{color:#fff!important}
body.re-theme input[type=range]{accent-color:#fff!important}
body.re-theme .modal-root,body.re-theme #settings-modal .set-row{color:#fff!important}
body.re-theme .cust-saved,body.re-theme .cust-saved{color:#9a9a9a!important}
body.re-theme .boom-icon{background:#000!important;border:1px solid #fff!important;color:#fff!important}
body.re-theme .dh-pill,body.re-theme #jz-hud .jh-phase,body.re-theme #boss-hud .bh-phase{background:#000!important;border:1px solid #fff!important;color:#fff!important}
body.re-theme #jz-hud .jh-bar,body.re-theme #boss-hud .bh-bar{background:#000!important;border:1px solid #fff!important}
body.re-theme #jz-hud .jh-bar i,body.re-theme #boss-hud .bh-bar i{background:#fff!important}
body.re-theme #jz-hud .jh-foot,body.re-theme #boss-hud .bh-foot,body.re-theme #boss-hud .bh-egg,body.re-theme #boss-hud .bh-num,body.re-theme #jz-hud .jh-num,body.re-theme #jz-cap{color:#bdbdbd!important;text-shadow:none!important}
body.re-theme #jz-hud .jh-name,body.re-theme #boss-hud .bh-name{color:#fff!important}
body.re-theme #boss-hud.phase2 .bh-phase{background:#fff!important;border-color:#fff!important;color:#000!important;box-shadow:none!important;animation:none!important}
body.re-theme #boss-hud .bh-mid,body.re-theme #jz-hud .jh-foot,body.re-theme #jz-scared{color:#bdbdbd!important}
body.re-theme #jz-scared{background:#000!important;border:1px solid #fff!important}
body.re-theme #d4-hud .dh-name{color:#fff!important;text-shadow:none!important}
body.re-theme #d4-hud .dh-phase{background:#000!important;border:1px solid #fff!important;color:#fff!important}
body.re-theme #d4-hud.phase2 .dh-phase{background:#fff!important;border-color:#fff!important;color:#000!important;box-shadow:none!important;animation:none!important}
body.re-theme #d4-hud.phase3 .dh-phase{background:#fff!important;border-color:#fff!important;color:#000!important;box-shadow:none!important;animation:d4pulse .45s ease-in-out infinite alternate!important}
body.re-theme #d4-hud .dh-bar{background:#000!important;border:1px solid #fff!important}
body.re-theme #d4-hud .dh-bar i{background:#fff!important}
body.re-theme #d4-hud.phase2 .dh-bar i,body.re-theme #d4-hud.phase3 .dh-bar i{background:#fff!important}
body.re-theme #d4-hud .dh-mid{background:rgba(255,255,255,.45)!important}
body.re-theme #d4-hud .dh-low{background:rgba(255,255,255,.7)!important}
body.re-theme #d4-hud .dh-info,body.re-theme #d4-hud.phase2 .dh-info,body.re-theme #d4-hud.phase3 .dh-info{color:#bdbdbd!important}
body.re-theme #d4-hud .dh-num{color:#fff!important}
body.re-theme #d4-hud .dh-prt-l{color:#fff!important;text-shadow:none!important}
body.re-theme #d4-hud .dh-prt-b{background:#000!important;border:1px solid #fff!important}
body.re-theme #d4-hud .dh-prt-b i{background:#fff!important}
body.re-theme #d4-cap{color:#fff!important;text-shadow:none!important}
body.re-theme #d4-flash{background:radial-gradient(ellipse at 50% 50%,#fff 0%,#f2f2f2 42%,#bfbfbf 100%)!important}
body.re-theme #d4-grade{background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,0) 40%,rgba(0,0,0,.62) 100%),repeating-linear-gradient(0deg,rgba(0,0,0,.20) 0px,rgba(0,0,0,.20) 1px,rgba(0,0,0,0) 1px,rgba(0,0,0,0) 3px),linear-gradient(180deg,rgba(255,255,255,.05),rgba(0,0,0,.05))!important}
body.re-theme #sim-flash{background:radial-gradient(ellipse at 50% 50%,#fff 0%,#fff 50%,#ececec 100%)!important}
body.re-theme .csh{background:#000!important;border:1px solid #fff!important;color:#fff!important}
body.re-theme .csh-name,body.re-theme .csh-bal,body.re-theme .csh-res,body.re-theme .csh-hint{color:#fff!important}
body.re-theme .csh-res.lose{color:#bdbdbd!important}
body.re-theme .csh-betv{background:#000!important;border:1px solid #fff!important;color:#fff!important}
body.re-theme .csh-x,body.re-theme .csh-btn{background:#000!important;color:#fff!important;border:1px solid #fff!important}
body.re-theme .csh-x:hover,body.re-theme .csh-btn:hover{background:#fff!important;color:#000!important;border-color:#fff!important}
body.re-theme .csh-btn.primary{background:#fff!important;color:#000!important;border-color:#fff!important}
body.re-theme .csh-btn.on{outline:2px solid #fff!important;outline-offset:1px!important}
body.re-theme #sim-mg{background:rgba(0,0,0,.84)!important}
body.re-theme #sim-mg .sim-mg-panel{background:#000!important;border:1px solid #fff!important}
body.re-theme #sim-mg .sim-mg-cell{background:#000!important;border:1px solid #4a4a4a!important}
body.re-theme #sim-mg .sim-mg-cell.on,body.re-theme #sim-mg .sim-mg-cell.hit,body.re-theme #sim-mg .sim-mg-cell.wrong{background:#fff!important;border-color:#fff!important;box-shadow:none!important}
body.re-theme #sim-mg .sim-mg-cell.wrong::after{color:#000!important}
body.re-theme #sim-mg .sim-mg-phase,body.re-theme #sim-mg .sim-mg-foot{color:#bdbdbd!important}
/* generic fallback so any later HUD (e.g. part_38) obeys the monochrome REALITY.ENGINE look */
body.re-theme [id$="-hud"]{color:#fff!important}
body.re-theme [id$="-hud"] [class*="bar"],body.re-theme [id*="-hud"] [class*="bar"]{background:#000!important;border:1px solid #fff!important;background-image:none!important}
body.re-theme [id$="-hud"] [class*="bar"] i,body.re-theme [id*="-hud"] [class*="bar"] i{background:#fff!important}
body.re-theme [id$="-hud"] [class*="name"],body.re-theme [id*="-hud"] [class*="name"]{color:#fff!important}
body.re-theme [id$="-hud"] [class*="phase"],body.re-theme [id*="-hud"] [class*="phase"]{background:#000!important;border:1px solid #fff!important;color:#fff!important;box-shadow:none!important;text-shadow:none!important}
body.re-theme ::selection{background:#fff;color:#000}`;
    document.head.appendChild(st);
  } catch (e) { }

  /* ---------------- unlock toggles (only appended once SIM is done) ---------------- */
  let mainToggle = null, mpToggle = null;
  function wireToggle(el, id) {
    el.id = id; el.type = 'button'; el.className = (id === 'um-re-toggle') ? 'um-btn' : 'mp-wide';
    const click = (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } toggleClassic(); };
    el.addEventListener('click', click);
    el.addEventListener('pointerdown', (e) => { try { e.stopPropagation(); } catch (er) { } });
  }
  function ensureToggles(meta) {
    if (meta.simDone) {
      if (!mainToggle) {
        try {
          const row = $d('.um-row');
          if (row) {
            mainToggle = document.createElement('button'); wireToggle(mainToggle, 'um-re-toggle');
            mainToggle.classList.add('re-no-brand');
            row.appendChild(mainToggle);
          }
        } catch (e) { }
      }
      if (!mpToggle) {
        try {
          const mp = document.getElementById('mp');
          if (mp) {
            mpToggle = document.createElement('button'); wireToggle(mpToggle, 'mp-re-toggle');
            mpToggle.classList.add('re-no-brand');
            const foot = mp.querySelector('.mp-foot');
            if (foot) mp.insertBefore(mpToggle, foot); else mp.appendChild(mpToggle);
          }
        } catch (e) { }
      }
    }
    const re = isReTheme(meta);
    if (mainToggle) {
      mainToggle.style.display = meta.simDone ? '' : 'none';
      mainToggle.textContent = re ? 'SWITCH UI · NORMAL' : 'SWITCH UI · REALITY.ENGINE';
      mainToggle.title = re ? 'Return to the classic room menu / UI' : 'Switch to the REALITY.ENGINE monochrome UI';
    }
    if (mpToggle) {
      mpToggle.style.display = meta.simDone ? 'block' : 'none';
      mpToggle.textContent = re ? 'UI STYLE: REALITY.ENGINE → NORMAL' : 'UI STYLE: NORMAL → REALITY.ENGINE';
    }
  }
  function toggleClassic() {
    const meta = metaMutable(); if (!meta) return false;
    if (!meta.simDone) return false;
    meta.classicUI = !meta.classicUI;
    saveMeta();
    applyAll(true);
    toast(meta.classicUI ? 'UI RESTORED TO NORMAL' : 'REALITY.ENGINE UI ENABLED', false);
    return true;
  }

  /* ---------------- trophy glow (midnight sleep scene / ending flashes) ---------------- */
  let trophyGlowLevel = 0, trophyGlowLight = null;
  function setTrophyGlow(level) {
    trophyGlowLevel = Math.max(0, +level || 0);
    for (const id of TROPHY_IDS) {
      const e = TROPHY_MATS[id]; if (!e || !e.mat) continue;
      try { e.mat.emissiveIntensity = e.base + trophyGlowLevel * (id === 'sim' ? 3.4 : 2.7); e.mat.needsUpdate = false; } catch (er) { }
    }
  }
  function ensureTrophyGlowLight() {
    if (trophyGlowLight) return trophyGlowLight;
    try {
      const p = (typeof livingG !== 'undefined' && livingG) ? livingG : scene;
      const L = new THREE.PointLight(0xffffff, 0, 2.4, 2); L.position.set(-0.22, 0.95, 1.16); p.add(L); trophyGlowLight = L;
    } catch (e) { }
    return trophyGlowLight;
  }
  function trophyGlowTick(dt, t) {
    if (trophyGlowLevel <= 0.001) { if (trophyGlowLight) { try { trophyGlowLight.intensity = 0; } catch (e) { } } return; }
    ensureTrophyGlowLight();
    if (trophyGlowLight) { try { trophyGlowLight.intensity = trophyGlowLevel * (0.7 + 0.25 * Math.sin(t * 2.6)); } catch (e) { } }
  }
  W.__trophyGlow = setTrophyGlow;
  try { ensureTrophyGlowLight(); } catch (e) { }

  /* ---------------- white star badge (beat the game via ANTIVIRUS or LET THINGS BE) ---------------- */
  let starBadge = null, starBadgeCss = null;
  function ensureStarBadge() {
    if (starBadge) return starBadge;
    try {
      if (!starBadgeCss) {
        starBadgeCss = document.createElement('style'); starBadgeCss.id = 'meta-star-style';
        starBadgeCss.textContent = '#meta-star-badge{display:none;text-align:center;margin:-6px 0 10px;font-size:24px;line-height:1;color:#fff;text-shadow:0 0 10px #fff,0 0 26px rgba(255,255,255,.85),0 0 48px rgba(255,255,255,.45);letter-spacing:0}' +
          '#meta-star-badge.on{display:block}' +
          '#meta-star-landing{display:none;position:fixed;right:18px;top:16px;z-index:10001;font-size:22px;line-height:1;color:#fff;text-shadow:0 0 10px #fff,0 0 24px rgba(255,255,255,.8);pointer-events:none}' +
          '#meta-star-landing.on{display:block}';
        (document.head || document.documentElement).appendChild(starBadgeCss);
      }
      const menu = $d('.ui-menu'); const title = $d('.um-title');
      starBadge = document.createElement('div'); starBadge.id = 'meta-star-badge'; starBadge.textContent = '\u2605'; starBadge.title = 'GAME COMPLETE';
      if (menu && title && title.parentNode === menu) menu.insertBefore(starBadge, title.nextSibling); else if (menu) menu.appendChild(starBadge); else document.body.appendChild(starBadge);
      const lb = document.createElement('div'); lb.id = 'meta-star-landing'; lb.textContent = '\u2605'; document.body.appendChild(lb);
    } catch (e) { }
    return starBadge;
  }
  function applyStarBadge(meta) {
    ensureStarBadge();
    try { if (starBadge) starBadge.classList.toggle('on', !!(meta && meta.star)); } catch (e) { }
    try { const lb = document.getElementById('meta-star-landing'); if (lb) lb.classList.toggle('on', !!(meta && meta.star)); } catch (e) { }
  }

  /* ---------------- REALITY.ENGINE text corruption: every ~60 s ALL visible text turns into ????? for 0.5 s ---------------- */
  const TXT_GLITCH = { active: false, until: 0, nextAt: 34 + Math.random() * 20, saved: [], timer: 0, seen: 0 };
  const TXT_GLITCH_SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CANVAS: 1, OPTION: 1, INPUT: 1, CODE: 1 };
  function textGlitchActive() { return TXT_GLITCH.active; }
  function textGlitchStart() {
    if (TXT_GLITCH.active) return false;
    if (!isReTheme(getMeta())) return false;
    TXT_GLITCH.active = true; TXT_GLITCH.until = performance.now() + 500; TXT_GLITCH.saved = [];
    try {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          const p = n.parentNode; if (!p || TXT_GLITCH_SKIP[p.nodeName]) return NodeFilter.FILTER_REJECT;
          if (p.closest && (p.closest('#meta-star-badge') || p.closest('#meta-star-landing') || p.closest('#dbgpanel'))) return NodeFilter.FILTER_REJECT;
          const t = n.nodeValue || ''; if (!t.trim()) return NodeFilter.FILTER_REJECT;
          if (p.offsetParent === null && p !== document.body) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      let node; while ((node = walker.nextNode())) { const orig = node.nodeValue; TXT_GLITCH.saved.push([node, orig]); node.nodeValue = '?????'; }
    } catch (e) { }
    return true;
  }
  function textGlitchRestore() {
    if (!TXT_GLITCH.active) return;
    TXT_GLITCH.active = false;
    for (let i = 0; i < TXT_GLITCH.saved.length; i++) { try { TXT_GLITCH.saved[i][0].nodeValue = TXT_GLITCH.saved[i][1]; } catch (e) { } }
    TXT_GLITCH.saved = [];
  }
  function textGlitchTick(dt) {
    if (TXT_GLITCH.active) { if (performance.now() >= TXT_GLITCH.until) textGlitchRestore(); return; }
    if (!isReTheme(getMeta())) { TXT_GLITCH.nextAt = Math.max(TXT_GLITCH.nextAt, 30 + Math.random() * 25); return; }
    TXT_GLITCH.nextAt -= dt;
    if (TXT_GLITCH.nextAt <= 0) { TXT_GLITCH.nextAt = 52 + Math.random() * 18; textGlitchStart(); }
  }
  W.__textGlitch = { fire: () => { TXT_GLITCH.active = false; TXT_GLITCH.nextAt = 45; return textGlitchStart(); }, active: textGlitchActive, state: () => ({ active: TXT_GLITCH.active, nextAt: +TXT_GLITCH.nextAt.toFixed(1) }) };

  /* ---------------- endgame meta transitions ---------------- */
  function endgameUnplug() {
    const meta = metaMutable(); if (!meta) return false;
    const m = normMeta(meta); m.ending = 'unplugged';
    M.meta = m; saveMeta(); applyAll();
    try { if (CS && CS.api && typeof CS.api.req === 'function') CS.api.req('POST', '/state', { meta: casNormMeta(M.meta) }).catch(() => { }); } catch (e) { }
    return true;
  }
  function endgameLetBe() {
    const meta = metaMutable(); if (!meta) return false;
    const m = normMeta(meta); m.ending = 'letbe'; m.star = true; m.jazzyWhiteEyes = true;
    M.meta = m; saveMeta(); applyAll();
    try { if (typeof W.__jazzyEyeGlow === 'object' && W.__jazzyEyeGlow.set) W.__jazzyEyeGlow.set(true); } catch (e) { }
    return true;
  }
  function endgameResetAntivirus() {
    const now = Date.now();
    const fresh = { simDone: false, classicUI: false, trophies: { prophet: false, d4: false, sim: false, jazzy: false, red: false }, ending: 'antivirus', star: true, jazzyWhiteEyes: false, resetAt: now };
    if (M) {
      M.meta = fresh;
      M.money = 0; M.peak = 0; M.losses = []; M.owned = {}; M.up = {}; M.stats = { earned: 0, lost: 0, won: 0, spins: 0, best: 0 };
      M.debt = 0; M.loanDue = 0; M.defaulted = false; M.penalty = ''; M.drugs = { turbo: 0, moon: 0, demon: 0, redDrink: 0, order: [] }; try { if (W.__consumables && W.__consumables.setRedDrinkCount) W.__consumables.setRedDrinkCount(0); } catch (e) { }
    }
    // reset level/XP but keep room3d-look (customization) and room3d-settings (settings)
    try { if (typeof PROG !== 'undefined' && PROG) { PROG.xp = 0; PROG.level = xpInfo(0).level; saveProg(); } } catch (e) { }
    try { localStorage.removeItem('room3d_loanStory_v1'); } catch (e) { }
    try { if (CS && CS.casPersist) CS.casPersist(); } catch (e) { }
    try { if (CS && CS.casApplyCosmetics) CS.casApplyCosmetics(); } catch (e) { }
    try { if (typeof window.__loanClearPenalty === 'function') window.__loanClearPenalty(); } catch (e) { }
    try { if (typeof loadProg === 'function') loadProg(); else if (typeof updateProgUI === 'function') updateProgUI(true); } catch (e) { }
    try { if (typeof W.__jazzyEyeGlow === 'object' && W.__jazzyEyeGlow.set) W.__jazzyEyeGlow.set(false); } catch (e) { }
    try { if (typeof W.__simCorruptReset === 'function') W.__simCorruptReset(); } catch (e) { }
    applyAll();
    // authoritative server reset for signed-in accounts (replaces wallet + progress + meta, keeps star)
    try {
      if (CS && CS.api && typeof CS.api.req === 'function' && CS.user) {
        CS.api.req('POST', '/state', { metaReset: 'antivirus', meta: casNormMeta(fresh) }).then((r) => {
          try { if (r && r.ok && r.data && r.data.wallet) CS.casSetWallet(r.data.wallet); } catch (e) { }
        }).catch(() => { });
      }
    } catch (e) { }
    saveMeta();
    return true;
  }

  /* ---------------- apply meta to trophy meshes / branding / toggles ---------------- */
  let booted = false, lastAll = false;
  function applyAll() {
    const meta = getMeta();
    applyTrophies(meta);
    const re = isReTheme(meta);
    try { document.body.classList.toggle('re-theme', re); } catch (e) { }
    ensureToggles(meta);
    applyStarBadge(meta);
    try { if (typeof W !== 'undefined' && W.__jazzyEyeGlow && W.__jazzyEyeGlow.set) W.__jazzyEyeGlow.set(!!meta.jazzyWhiteEyes); } catch (e) { }
    applyBrandText(); // transforms when re-theme is on, restores originals when it is off
    const all = allTrophies(meta);
    if (all && !lastAll) {
      if (booted) {
        toast('ALL TROPHIES COLLECTED · REALITY.ENGINE // ???', true);
        try { W.dispatchEvent(new CustomEvent('all-trophies-collected', { detail: meta })); } catch (e) { }
        try { if (typeof W.__onAllTrophies === 'function') W.__onAllTrophies(meta); } catch (e) { }
      }
    }
    lastAll = all;
  }
  function unlockTrophy(id) {
    if (TROPHY_IDS.indexOf(id) < 0) return false;
    const meta = metaMutable(); if (!meta) return false;
    const m = normMeta(meta);
    let changed = false;
    if (!m.trophies[id]) { m.trophies[id] = true; changed = true; }
    if (id === 'sim' && !m.simDone) { m.simDone = true; changed = true; }
    if (id === 'sim' && m.ending === 'antivirus') { m.ending = ''; changed = true; }
    if (!changed) return false;
    M.meta = m;
    saveMeta();
    applyAll();
    const def = TROPHY_DEFS[id];
    toast('ENCOUNTER COMPLETE · ' + def.name.toUpperCase() + ' TROPHY PLACED ON YOUR ROOM DESK', true);
    if (id === 'sim') toast('REALITY.ENGINE UNLOCKED — MAIN MENU UPDATED', true);
    if (allTrophies(m) && !lastAll) {
      lastAll = true;
      toast('ALL TROPHIES COLLECTED · REALITY.ENGINE // ???', true);
      try { W.dispatchEvent(new CustomEvent('all-trophies-collected', { detail: m })); } catch (e) { }
      try { if (typeof W.__onAllTrophies === 'function') W.__onAllTrophies(m); } catch (e) { }
    }
    return true;
  }
  function forceUiMode(mode) {
    const meta = metaMutable(); if (!meta) return false;
    if (mode === 'classic') meta.classicUI = true;
    else if (mode === 'engine') meta.classicUI = false;
    saveMeta(); applyAll(); return true;
  }

  /* ---------------- encounter hooks ---------------- */
  // SIM encounter (part_32 calls this when the reboot/exit finishes)
  W.__onSimEncounterDone = function () { return unlockTrophy('sim'); };
  try { W.addEventListener('sim-encounter-done', () => unlockTrophy('sim')); } catch (e) { }

  // RED gladiator trophy: the colosseum gauntlet (part_39) dispatches this on champion victory; it also calls
  // window.__meta.unlock('red') directly, this listener is the safety net for older callers.
  try { W.addEventListener('gladiator-won', () => { try { unlockTrophy('red'); } catch (e) { } }); } catch (e) { }

  // Prophet boss: wrap the public stop() and award the orange trophy only on victory
  try {
    const bs = W.__bossStage;
    if (bs && typeof bs.stop === 'function' && !bs.__metaTrophyWrapped) {
      const origStop = bs.stop;
      bs.stop = function () {
        let win = false;
        try { const st = (typeof bs.state === 'function') ? bs.state() : null; win = !!(st && st.victory); } catch (e) { }
        const res = origStop.apply(this, arguments);
        if (win) { try { unlockTrophy('prophet'); } catch (e) { } }
        return res;
      };
      bs.__metaTrophyWrapped = true;
    }
  } catch (e) { }

  // D4N1GX-48: hook the existing spare-room awardTrophy (called on victory) and move the blue trophy to the ROOM desk
  try {
    const sg = W.__spareGame;
    try { if (sg && sg.SG && sg.SG.trophyG) sg.SG.trophyG.visible = false; } catch (e) { }
    if (sg && typeof sg.awardTrophy === 'function' && !sg.__metaTrophyWrapped) {
      const origAward = sg.awardTrophy;
      sg.awardTrophy = function () {
        let res;
        try { res = origAward.apply(this, arguments); } catch (e) { res = true; }
        try { if (sg.SG && sg.SG.trophyG) sg.SG.trophyG.visible = false; } catch (e) { }
        try { unlockTrophy('d4'); } catch (e) { }
        return res === undefined ? true : res;
      };
      sg.__metaTrophyWrapped = true;
    }
  } catch (e) { }

  // Jazzy boss + Prophet: poll the encounter states; award trophies when the fights finish
  let jzPrevActive = false, jzPrevSub = '', prophetAwarded = false, metaPollT = 0;
  try {
    frameHooks.push(function metaFrame(dt) {
      if (dt > 0) metaPollT -= dt;
      if (metaPollT > 0) return;
      metaPollT = 0.35;
      try {
        const bs = W.__bossStage;
        if (bs && typeof bs.state === 'function') {
          const pst = bs.state();
          if (pst && !pst.active && pst.victory) {
            if (!prophetAwarded) { prophetAwarded = true; unlockTrophy('prophet'); }
          } else if (pst && pst.active) prophetAwarded = false;
          else if (pst && !pst.victory) prophetAwarded = false;
        }
      } catch (e) { }
      try {
        const jb = W.__jazzyBoss;
        if (jb && typeof jb.state === 'function') {
          const st = jb.state();
          if (st && st.active) { jzPrevActive = true; jzPrevSub = st.sub || ''; }
          else if (jzPrevActive) {
            const sub = jzPrevSub;
            jzPrevActive = false; jzPrevSub = '';
            if (sub === 'win' || sub === 'lose' || sub === 'laserdeath' || sub === 'end') unlockTrophy('jazzy');
          }
        }
      } catch (e) { }
    });
  } catch (e) { }

  // account switch / login / logout updates apply via this hook (casSetWallet, casApplyServerWallet, casApplySession)
  W.__metaChanged = function () { try { applyAll(); } catch (e) { } };

  try {
    frameHooks.push(function metaFxFrame(dt) {
      try { if (TXT_GLITCH.active || isReTheme(getMeta())) textGlitchTick(dt > 0 ? Math.min(0.05, dt) : 0.016); } catch (e) { }
      try { if (trophyGlowLevel > 0.001) trophyGlowTick(dt, typeof totalT === 'number' ? totalT : performance.now() / 1000); } catch (e) { }
    });
  } catch (e) { }

  /* ---------------- boot ---------------- */
  try { buildTrophies(); } catch (e) { console.warn('[meta] trophies', e); }
  try { applyAll(); } catch (e) { }
  booted = true;
  try {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { try { applyAll(); } catch (e) { } });
  } catch (e) { }

  /* ---------------- admin helpers (used by the admin console in part_35) ---------------- */
  function adminSetMeta(patch) {
    const meta = metaMutable(); if (!meta || !patch || typeof patch !== 'object') return false;
    const m = normMeta(meta);
    if (patch.trophies && typeof patch.trophies === 'object') {
      for (const k of TROPHY_IDS) if (patch.trophies[k] !== undefined) m.trophies[k] = !!patch.trophies[k];
      m.simDone = !!m.trophies.sim;
    }
    if (patch.simDone !== undefined && !(patch.trophies && patch.trophies.sim !== undefined)) m.simDone = !!patch.simDone;
    if (patch.ending !== undefined) m.ending = (patch.ending === 'unplugged' || patch.ending === 'antivirus' || patch.ending === 'letbe') ? patch.ending : '';
    if (patch.star !== undefined) m.star = !!patch.star;
    if (patch.classicUI !== undefined) m.classicUI = !!patch.classicUI;
    if (patch.jazzyWhiteEyes !== undefined) m.jazzyWhiteEyes = !!patch.jazzyWhiteEyes;
    if (patch.bumpReset !== false) m.resetAt = Math.max(Date.now(), m.resetAt + 1);
    M.meta = m;
    try { if (CS && CS.casPersist) CS.casPersist(); } catch (e) { }
    applyAll();
    try { if (W.__metaChanged) W.__metaChanged(); } catch (e) { }
    try { if (!patch.noSync) saveMeta(); } catch (e) { }
    return m;
  }
  function adminApplyServerMeta(serverMeta) {
    if (!M) return false;
    const m = normMeta(serverMeta); M.meta = m;
    try { if (CS && CS.casPersist) CS.casPersist(); } catch (e) { }
    applyAll();
    try { if (W.__metaChanged) W.__metaChanged(); } catch (e) { }
    return m;
  }

  /* ---------------- debug API ---------------- */
  W.__meta = {
    state: () => { const m = getMeta(); return { simDone: m.simDone, classicUI: m.classicUI, reTheme: isReTheme(m), trophies: Object.assign({}, m.trophies), allCollected: allTrophies(m), ending: m.ending, star: m.star, jazzyWhiteEyes: m.jazzyWhiteEyes, resetAt: m.resetAt, groups: Object.keys(TROPHY_GROUPS).length, visible: TROPHY_IDS.reduce((o, k) => { o[k] = !!(TROPHY_GROUPS[k] && TROPHY_GROUPS[k].visible); return o; }, {}) }; },
    unlock: unlockTrophy, toggleClassic, forceUiMode, apply: applyAll,
    setUI: (mode) => forceUiMode(mode),
    setTrophyGlow: setTrophyGlow, textGlitch: () => { TXT_GLITCH.active = false; return textGlitchStart(); },
    endgame: { unplug: endgameUnplug, letbe: endgameLetBe, resetAntivirus: endgameResetAntivirus },
    admin: {
      set: (patch) => adminSetMeta(patch),
      unban: () => adminSetMeta({ ending: '' }),
      lock: () => adminSetMeta({ ending: 'unplugged' }),
      applyServerMeta: (m) => adminApplyServerMeta(m),
      resetProgress: () => { endgameResetAntivirus(); return true; }
    },
    reset: () => { if (!M) return false; M.meta = normMeta(null); saveMeta(); applyAll(); return true; }
  };
})();
