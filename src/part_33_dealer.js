/* PART 33 — TRENCH-COAT DOG DEALER: shady living-room NPC, illegal drugs, buffs/crashes, MP sync */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const CS = (W.__casino && W.__casino.CS) ? W.__casino.CS : null;
  const M = (W.__casino && W.__casino.M) ? W.__casino.M : null;

  /* ---------------- drugs ---------------- */
  const DRUGS = [
    { id: 'turbo', name: 'TURBO KIBBLE', price: 220, high: 8, crash: 2.5, color: 0xff6b2e, label: '2x SPEED + GIANT FISTS' },
    { id: 'moon', name: 'MOON DUST', price: 340, high: 8, crash: 2, color: 0x9df3ff, label: 'LOW GRAV MEGA JUMPS' },
    { id: 'demon', name: 'DEMON ESPRESSO', price: 280, high: 6, crash: 2.5, color: 0xff2b55, label: 'RAPID PUNCH + RED EYES' }
  ];
  const DRUG_BY_ID = {}; for (const d of DRUGS) DRUG_BY_ID[d.id] = d;

  /* ---------------- unified consumables: drugs + red drink + cooldown lockout ----------------
     Both item families share the same cooldown clock/feedback helpers: drugs lock out for 9s, the red drink
     for 15s. HUD slots dim + tick down; re-use during cooldown is blocked with a toast / error cue. */
  const CONSUMABLE_CD = { drug: 9, drink: 15 };
  const RED_DRINK = { count: 0 };
  const CD = { drugUntil: 0, drinkUntil: 0 };
  function cdRemain(kind) { const u = CD[kind] || 0; const r = (u - performance.now()) / 1000; return r > 0 ? r : 0; }
  function cdBlocked(kind, label) {
    const rem = cdRemain(kind);
    if (rem <= 0) return false;
    try { if (CS && typeof CS.casSfx === 'function') CS.casSfx('err'); } catch (e) { }
    try { if (typeof showToast === 'function') showToast((label || 'ITEM') + ' COOLING DOWN · ' + Math.ceil(rem) + 's', false); } catch (e) { }
    return true;
  }
  /* acquisition-order hotbar: item ids in first-acquired order; keys 4..7 follow the live owned list,
     so depleting an item removes it and later items shift up into earlier slots */
  const CONSUMABLE_IDS = ['turbo', 'moon', 'demon', 'redDrink'];
  const HOTBAR_KEYS = ['4', '5', '6', '7'];
  function itemCount(id) {
    if (id === 'redDrink') return Math.max(0, Math.round(+(M && M.drugs && M.drugs.redDrink) || 0)) || Math.max(0, RED_DRINK.count | 0);
    return Math.max(0, Math.round(+(M && M.drugs && M.drugs[id]) || 0));
  }
  function syncRedToDrugs() { try { if (M) { if (!M.drugs) M.drugs = { turbo: 0, moon: 0, demon: 0, redDrink: 0, order: [] }; M.drugs.redDrink = Math.max(0, Math.min(99, RED_DRINK.count | 0)); } } catch (e) { } }
  function ownedSlots() {
    const ord = [];
    try {
      const raw = (M && M.drugs && Array.isArray(M.drugs.order)) ? M.drugs.order : [];
      for (const id of raw) { if (CONSUMABLE_IDS.indexOf(id) >= 0 && ord.indexOf(id) < 0 && itemCount(id) > 0) ord.push(id); }
    } catch (e) { }
    for (const id of CONSUMABLE_IDS) { if (itemCount(id) > 0 && ord.indexOf(id) < 0) ord.push(id); }
    return ord.slice(0, 4);
  }
  function noteAcquired(id, prevCount) {
    try {
      if (!M) return;
      if (!M.drugs) M.drugs = { turbo: 0, moon: 0, demon: 0, redDrink: 0, order: [] };
      if (!Array.isArray(M.drugs.order)) M.drugs.order = [];
      const ord = M.drugs.order.filter(x => CONSUMABLE_IDS.indexOf(x) >= 0);
      if ((prevCount | 0) <= 0 && itemCount(id) > 0 && ord.indexOf(id) < 0) ord.push(id);
      M.drugs.order = ord.filter(x => itemCount(x) > 0);
    } catch (e) { }
  }
  function noteDepleted(id) {
    try { if (M && M.drugs && Array.isArray(M.drugs.order)) M.drugs.order = M.drugs.order.filter(x => x !== id); } catch (e) { }
  }
  function redDrinkCount() { return Math.max(0, RED_DRINK.count | 0); }
  function addRedDrink(n) {
    const add = (n == null ? 1 : n) | 0;
    const prev = redDrinkCount();
    RED_DRINK.count = Math.min(99, prev + Math.max(0, add));
    syncRedToDrugs(); noteAcquired('redDrink', prev);
    try { if (CS && typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { }
    try { renderStash(true); } catch (e) { }
    return RED_DRINK.count;
  }
  function useItem(id) {
    if (id === 'redDrink') return useRedDrink();
    return useDrug(id);
  }

  /* ---------------- dealer state ---------------- */
  const DEALER = {
    g: null, built: false, visible: false, npc: null, fallback: null,
    x: 0.85 * (typeof WORLD_SCALE !== 'undefined' ? WORLD_SCALE : 1.25),
    z: 6.0 * (typeof WORLD_SCALE !== 'undefined' ? WORLD_SCALE : 1.25),
    yaw: 0, t: 0, spawnCd: 6, activeT: 0, activeDur: 58, spawnT: 1,
    redGlow: null, redMat: null, promptPulse: 0,
    fromDog: false, pendingRemoteHide: false, pendingRemoteSpawn: null
  };

  /* ---------------- drug state ---------------- */
  const DRUG = {
    self: null, // {kind, phase:'high'|'crash', t, dur, crashDur}
    remotes: new Map(), // id -> {kind, phase, t, dur, crashDur}
    highMulSpeed: 1, highMulJump: 1, highMulGrav: 1, highMulCd: 1,
    selfEye: null, selfEyeMat: null
  };

  /* ---------------- CSS ---------------- */
  try {
    const st = document.createElement('style'); st.id = 'dealer-style';
    st.textContent =
      '#drug-hud{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:55;pointer-events:none;opacity:0;transition:opacity .2s;font-family:inherit;text-align:center}' +
      'body.playing #drug-hud.show{opacity:1}' +
      '.dh-pill{display:inline-block;padding:6px 14px;border-radius:4px;font-weight:900;font-size:13px;letter-spacing:1px;border:1.5px solid #fff;backdrop-filter:blur(4px)}' +
      '.dh-high{background:#fff;color:#000;box-shadow:0 0 14px rgba(255,255,255,.35)}' +
      '.dh-crash{background:#000;color:#fff;box-shadow:0 0 14px rgba(0,0,0,.6)}' +
      '#dealer-modal .cas-item.dealer{border-color:#fff}' +
      '#dealer-modal .dealer-price{color:#fff}' +
      '#drug-stash{position:fixed;left:16px;bottom:calc(96px + env(safe-area-inset-bottom,0px));z-index:56;display:none;gap:6px;font-family:inherit;flex-wrap:wrap;max-width:min(70vw,420px)}' +
      'body.playing #drug-stash.show{display:flex}' +
      '.ds-slot{pointer-events:auto;cursor:pointer;user-select:none;-webkit-user-select:none;display:flex;align-items:center;gap:7px;padding:7px 10px;background:rgba(0,0,0,.9);border:1.5px solid rgba(255,255,255,.9);border-radius:4px;color:#fff;font-weight:900;font-size:11px;letter-spacing:.8px;text-transform:uppercase;backdrop-filter:blur(4px);box-shadow:0 2px 10px rgba(0,0,0,.45);transition:transform .08s,background .12s,color .12s}' +
      '.ds-slot:hover{background:#fff;color:#000}' +
      '.ds-slot:active{transform:scale(.95)}' +
      '.ds-slot .ds-key{display:inline-block;min-width:18px;text-align:center;padding:2px 4px;border:1px solid currentColor;border-radius:3px;font-size:10px;line-height:1.1}' +
      '.ds-slot .ds-name{opacity:.88}' +
      '.ds-slot .ds-count{font-size:13px}' +
      '.ds-slot .ds-cd{font-size:10px;letter-spacing:.4px;opacity:.9}' +
      '.ds-slot.cooling{opacity:.55;filter:saturate(.55)}' +
      '.ds-slot.empty{opacity:.32}' +
      '.ds-slot.empty:hover{background:rgba(0,0,0,.9);color:#fff}';
    document.head.appendChild(st);
  } catch (e) { }

  /* ---------------- DOM ---------------- */
  const drugHud = document.createElement('div'); drugHud.id = 'drug-hud'; document.body.appendChild(drugHud);
  const drugStash = document.createElement('div'); drugStash.id = 'drug-stash'; document.body.appendChild(drugStash);
  function drugCount(kind) { return Math.max(0, Math.round(+(M && M.drugs && M.drugs[kind]) || 0)); }
  let _stashSig = '';
  function renderStash(force) {
    const drugCd = Math.ceil(cdRemain('drug')), drinkCd = Math.ceil(cdRemain('drink'));
    const slots = ownedSlots();
    const sig = slots.join(',') + '|' + slots.map(id => itemCount(id)).join('|') + '|' + drugCd + '|' + drinkCd;
    if (!force && sig === _stashSig) return;
    _stashSig = sig;
    const any = slots.length > 0;
    drugStash.classList.toggle('show', any);
    if (!any) { if (drugStash.innerHTML !== '') drugStash.innerHTML = ''; return; }
    let h = '';
    for (let i = 0; i < slots.length; i++) {
      const id = slots[i], n = itemCount(id);
      const isDrink = id === 'redDrink';
      const d = isDrink ? null : DRUG_BY_ID[id];
      const nm = isDrink ? 'RED DRINK' : d.name;
      const title = isDrink ? 'RED DRINK — +20% MAX HP' : (d.name + ' — ' + d.label);
      const cd = isDrink ? drinkCd : drugCd;
      h += '<div class="ds-slot' + (cd > 0 ? ' cooling' : '') + '" data-item="' + id + '" title="' + title + '"><span class="ds-key">' + HOTBAR_KEYS[i] + '</span><span class="ds-name">' + nm + '</span>' + (cd > 0 ? '<span class="ds-cd">' + cd + 's</span>' : '') + '<span class="ds-count">x' + n + '</span></div>';
    }
    drugStash.innerHTML = h;
    drugStash.querySelectorAll('.ds-slot').forEach(el => {
      el.onclick = (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        useItem(el.getAttribute('data-item'));
      };
    });
  }

  /* ---------------- audio: zipper cue ---------------- */
  function zipperSfx() {
    try {
      const a = (typeof casOut === 'function') ? casOut() : null;
      const ctx = a ? a.ctx : (typeof audioCtx === 'function' ? audioCtx() : null);
      if (!ctx) return;
      const out = a ? a.out : ctx.destination;
      const t0 = ctx.currentTime;
      // sketchy zipper: rapid rising clicks
      for (let i = 0; i < 9; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'square';
        const f = 220 + i * 90;
        o.frequency.setValueAtTime(f, t0 + i * 0.045);
        o.frequency.exponentialRampToValueAtTime(f * 1.4, t0 + i * 0.045 + 0.035);
        g.gain.setValueAtTime(0.0001, t0 + i * 0.045);
        g.gain.exponentialRampToValueAtTime(0.18, t0 + i * 0.045 + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.045 + 0.04);
        o.connect(g); g.connect(out); o.start(t0 + i * 0.045); o.stop(t0 + i * 0.045 + 0.05);
      }
      // low rumble
      const o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o2.type = 'sawtooth'; o2.frequency.value = 55;
      g2.gain.setValueAtTime(0.22, t0); g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
      o2.connect(g2); g2.connect(out); o2.start(t0); o2.stop(t0 + 0.55);
    } catch (e) { }
  }

  /* ---------------- build dealer NPC: real Jazzy GLB clone in a trench coat + fedora ---------------- */
  function buildDealerFallback() {
    const g = new THREE.Group();
    const coatM = new THREE.MeshStandardMaterial({ color: 0x2a2218, roughness: 0.7, metalness: 0.05 });
    const furM = new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.85 });
    const darkM = new THREE.MeshStandardMaterial({ color: 0x141014, roughness: 0.6 });
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.3, 12), coatM); leg.position.set(sx * 0.16, 0.15, 0); g.add(leg);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), darkM); foot.position.set(sx * 0.16, 0.025, 0.05); foot.scale.set(1.2, 0.5, 1.4); g.add(foot);
    }
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.28), coatM); body.position.set(0, 0.52, 0); g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), furM); head.position.set(0, 0.96, -0.04); g.add(head);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.17), furM); snout.position.set(0, 0.92, -0.18); g.add(snout);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2b55, toneMapped: false }));
      eye.position.set(sx * 0.07, 1.0, -0.16); g.add(eye);
    }
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 16), darkM); brim.position.set(0, 1.14, -0.04); g.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.155, 0.13, 16), darkM); crown.position.set(0, 1.22, -0.04); g.add(crown);
    return g;
  }
  function dealerEnsureModel() {
    if (!DEALER.g || DEALER.npc) return;
    if (typeof chBuildJazzyNPC !== 'function') return;
    const npc = chBuildJazzyNPC({ scale: 1.28, costume: 'dealer', name: 'ShadyDealerJazzy' });
    if (!npc) return;
    if (DEALER.fallback) { DEALER.g.remove(DEALER.fallback); DEALER.fallback = null; }
    DEALER.g.add(npc.root); DEALER.npc = npc;
  }
  function buildDealer() {
    if (DEALER.built) return;
    DEALER.built = true;
    const g = new THREE.Group();
    g.visible = false;
    DEALER.g = g;
    dealerEnsureModel();
    if (!DEALER.npc) { DEALER.fallback = buildDealerFallback(); g.add(DEALER.fallback); }
    // (no interact aura sprite: the old fallback SpriteMaterial had no texture and rendered as a pink square;
    //  the dealer is marked by his glowing red eyes + fedora/trench coat instead)
    DEALER.redMat = null; DEALER.redGlow = null;
    g.position.set(DEALER.x, 0, DEALER.z);
    g.rotation.y = DEALER.yaw;
    scene.add(g);
  }

  /* ---------------- spawn logic ---------------- */
  function dealerNear() {
    if (!DEALER.visible || !DEALER.g) return false;
    const dx = player.x - DEALER.x, dz = player.z - DEALER.z;
    return Math.hypot(dx, dz) < 2.6 && player.y < 1.2;
  }
  function dealerBlockedByUi() {
    try {
      if (seated) return true;
      if (DEALER.visible && !playing) return true;
      if (CS && CS.modal) return true;
      if (W.__cutscene && W.__cutscene.active) return true;
      if (typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.dead || FIGHT.downed)) return true;
    } catch (e) { }
    return false;
  }
  function dealerAimed() {
    try {
      if (typeof lookingAt !== 'function') return true;
      return lookingAt(DEALER.x, 0.9, DEALER.z, 0.72);
    } catch (e) { return false; }
  }
  function dealerFocusable() {
    if (!DEALER.visible || !playing || dealerBlockedByUi()) return false;
    if (typeof propCarrying === 'function' && propCarrying()) return false;
    return dealerNear() && dealerAimed();
  }
  function dealerPrompt() {
    if (!dealerFocusable()) return '';
    return IS_MOBILE ? 'TAP USE — DEAL (shady)' : 'E — DEAL (shady)';
  }
  function interactDealer() {
    if (!dealerFocusable()) return false;
    openDealerModal();
    return true;
  }

  /* ---------------- dealer modal ---------------- */
  function openDealerModal() {
    if (CS && CS.modal) try { CS.casCloseModal(); } catch (e) { }
    const html = '<div class="cas-head"><h3 class="cas-title" style="color:#fff">SHADY DOG · DEALER</h3><button class="cas-x" id="cas-x">✕</button></div>' +
      '<div class="cas-note" style="margin-bottom:8px">"Heh heh. Don\'t tell Jazzy. Cash only, no refunds, no regrets... maybe regrets."</div>' +
      '<div class="cas-shop-list" id="dealer-list"></div>' +
      '<div class="cas-note">Bought drugs go into your STASH. Keys 4-7 follow the order you picked things up — when one runs out, the next item moves up. Effects are short, comedowns are mild now.</div>';
    if (CS && typeof CS.casOpenModal === 'function') {
      CS.casOpenModal(html);
      const list = $c('dealer-list') || document.getElementById('dealer-list');
      if (list) {
        for (const d of DRUGS) {
          const card = document.createElement('div');
          card.className = 'cas-item dealer';
          card.innerHTML = '<h4>' + d.name + '</h4><p>' + d.label + '</p>' +
            '<p style="font-size:10px;opacity:.7">High ' + d.high + 's · Mild crash ' + d.crash + 's · Takes the first free stash slot (keys 4-7)</p>' +
            '<div class="cas-row"><span class="cas-price dealer-price">$' + d.price + '</span>' +
            '<span style="font-size:10px;font-weight:800;letter-spacing:.5px" data-owned="' + d.id + '">IN STASH x' + drugCount(d.id) + '</span>' +
            '<button class="cas-btn red sm" data-drug="' + d.id + '">BUY</button></div>';
          list.appendChild(card);
        }
        updateDealerCounts();
        list.querySelectorAll('button[data-drug]').forEach(btn => {
          btn.onclick = () => buyDrug(btn.getAttribute('data-drug'));
        });
      }
    } else {
      // fallback: alert
      try { alert('Dealer shop unavailable'); } catch (e) { }
    }
  }

  function updateDealerCounts() {
    const root = document.getElementById('dealer-list'); if (!root) return;
    root.querySelectorAll('[data-owned]').forEach(el => {
      const k = el.getAttribute('data-owned'), n = drugCount(k);
      el.textContent = 'IN STASH x' + n;
      el.style.opacity = n > 0 ? '1' : '.55';
    });
  }
  async function buyDrug(kind) {
    const d = DRUG_BY_ID[kind]; if (!d) return;
    if (M && typeof M.money === 'number' && M.money < d.price) {
      try { if (CS && typeof CS.casSfx === 'function') CS.casSfx('err'); } catch (e) { }
      try { if (typeof showToast === 'function') showToast('NOT ENOUGH CASH', false); } catch (e) { }
      return;
    }
    let ok = false;
    const prevCount = drugCount(kind);
    if (M) {
      if (CS && CS.api && CS.api.enabled && CS.api.enabled()) {
        const rr = await CS.api.req('POST', '/drugs/buy', { kind: kind });
        if (!rr.ok) {
          try { if (CS && typeof CS.casSfx === 'function') CS.casSfx('err'); } catch (e) { }
          try { if (typeof showToast === 'function') showToast(((rr && rr.err) || 'PAYMENT FAILED').toUpperCase(), false); } catch (e) { }
          return;
        }
        CS.api.applyWallet(rr.data.wallet);
        ok = true;
      } else {
        if (!M.drugs) M.drugs = { turbo: 0, moon: 0, demon: 0 };
        M.money -= d.price; M.drugs[kind] = drugCount(kind) + 1;
        try { if (CS && typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { }
        try { if (CS && typeof CS.casHud === 'function') CS.casHud(); } catch (e) { }
        ok = true;
      }
    }
    if (!ok) return;
    noteAcquired(kind, prevCount);
    try { if (CS && typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { }
    try { if (CS && typeof CS.casSfx === 'function') CS.casSfx('click'); } catch (e) { }
    renderStash(true);
    updateDealerCounts();
    try { const si = ownedSlots().indexOf(kind); showToast(d.name + ' ADDED TO STASH — PRESS ' + (si >= 0 ? HOTBAR_KEYS[si] : '4') + ' TO USE', true); } catch (e) { }
  }
  /* consume a drug from the inventory stash on demand (desktop 4/5/6, mobile tap on the stash slot) */
  function useDrug(kind) {
    const d = DRUG_BY_ID[kind]; if (!d) return false;
    if (drugCount(kind) <= 0) {
      try { if (CS && typeof CS.casSfx === 'function') CS.casSfx('err'); } catch (e) { }
      try { if (typeof showToast === 'function') showToast('NO ' + d.name + ' IN STASH', false); } catch (e) { }
      return false;
    }
    if (typeof playing !== 'undefined' && !playing) return false;
    if (CS && CS.modal) return false;
    if (cdBlocked('drug', d.name)) return false;
    if (typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.dead || FIGHT.downed)) {
      try { if (typeof showToast === 'function') showToast('CANNOT USE ITEMS RIGHT NOW', false); } catch (e) { }
      return false;
    }
    const localId = (typeof MP !== 'undefined' && MP && MP.myId) ? MP.myId : 'local';
    const prev = DRUG.self;
    if (prev) {
      try { if (prev.kind === 'turbo') setSelfFists(1.0); if (prev.kind === 'demon') ensureSelfEye(false); } catch (e) { }
    }
    M.drugs[kind] = drugCount(kind) - 1;
    if (drugCount(kind) <= 0) noteDepleted(kind);
    CD.drugUntil = performance.now() + CONSUMABLE_CD.drug * 1000;
    try { if (CS && typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { }
    if (CS && CS.api && CS.api.enabled && CS.api.enabled()) {
      CS.api.req('POST', '/drugs/use', { kind: kind }).then(rr => {
        if (rr.ok && rr.data && rr.data.wallet) { CS.api.applyWallet(rr.data.wallet); renderStash(true); }
      }).catch(() => { });
    } else {
      try { if (CS && typeof CS.casHud === 'function') CS.casHud(); } catch (e) { }
    }
    zipperSfx();
    try { if (typeof camShake !== 'undefined') camShake = Math.max(camShake || 0, 0.3); } catch (e) { }
    try { if (typeof showToast === 'function') showToast(d.name + ' · ' + d.label, true); } catch (e) { }
    startDrug(kind, localId);
    try {
      const msg = { t: 'drug', act: 'start', i: localId, kind: kind, ts: Date.now() };
      if (typeof extraSend === 'function') extraSend(msg);
    } catch (e) { }
    renderStash(true);
    return true;
  }
  /* consume a collected red plastic drink: +20% of max HP, 15s lockout, blocked while dead/downed/full */
  function useRedDrink() {
    if (redDrinkCount() <= 0) {
      try { if (CS && typeof CS.casSfx === 'function') CS.casSfx('err'); } catch (e) { }
      try { if (typeof showToast === 'function') showToast('NO RED DRINK IN STASH', false); } catch (e) { }
      return false;
    }
    if (typeof playing !== 'undefined' && !playing) return false;
    if (CS && CS.modal) return false;
    if (typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.dead || FIGHT.downed)) {
      try { if (typeof showToast === 'function') showToast('CANNOT DRINK RIGHT NOW', false); } catch (e) { }
      return false;
    }
    if (cdBlocked('drink', 'RED DRINK')) return false;
    const mx = (typeof maxHpVal === 'function') ? maxHpVal() : ((typeof FIGHT !== 'undefined' && FIGHT && FIGHT.maxHp) || 300);
    const before = (typeof FIGHT !== 'undefined' && FIGHT && typeof FIGHT.hp === 'number') ? FIGHT.hp : 0;
    if (before >= mx - 0.5) {
      try { if (CS && typeof CS.casSfx === 'function') CS.casSfx('err'); } catch (e) { }
      try { if (typeof showToast === 'function') showToast('ALREADY AT FULL HEALTH', false); } catch (e) { }
      return false;
    }
    RED_DRINK.count = Math.max(0, redDrinkCount() - 1);
    syncRedToDrugs();
    if (RED_DRINK.count <= 0) noteDepleted('redDrink');
    try { if (CS && typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { }
    if (typeof FIGHT !== 'undefined' && FIGHT) FIGHT.hp = Math.min(mx, before + Math.ceil(mx * 0.20));
    CD.drinkUntil = performance.now() + CONSUMABLE_CD.drink * 1000;
    // plastic bottle cue (no glass clink), heal chime, pickup chirp
    try { if (typeof sfx === 'function') sfx('clat_plastic', 0.55, 1.25); } catch (e) { }
    try { if (typeof sfx === 'function') sfx('pickup', 0.8); } catch (e) { }
    try { if (typeof sfx === 'function') sfx('heal', 0.95); } catch (e) { }
    try { if (typeof showToast === 'function') showToast('RED DRINK · +20% HEALTH · +' + Math.max(0, Math.round(((typeof FIGHT !== 'undefined' && FIGHT) ? FIGHT.hp : 0) - before)) + ' HP', 'heal'); } catch (e) { }
    try { if (typeof mpSendState === 'function') mpSendState(); } catch (e) { }
    renderStash(true);
    return true;
  }

  /* ---------------- drug application ---------------- */
  function startDrug(kind, playerId) {
    const d = DRUG_BY_ID[kind]; if (!d) return;
    const id = playerId || 'local';
    const isSelf = (!MP || id === MP.myId || id === 'local');
    if (isSelf) {
      DRUG.self = { kind: kind, phase: 'high', t: d.high, dur: d.high, crashDur: d.crash };
      // speed/jump/cd/gravity modifiers
      if (kind === 'turbo') { DRUG.highMulSpeed = 2.0; DRUG.highMulJump = 1; DRUG.highMulGrav = 1; DRUG.highMulCd = 1; }
      else if (kind === 'moon') { DRUG.highMulSpeed = 1; DRUG.highMulJump = 1.8; DRUG.highMulGrav = 0.35; DRUG.highMulCd = 1; }
      else if (kind === 'demon') { DRUG.highMulSpeed = 1.15; DRUG.highMulJump = 1; DRUG.highMulGrav = 1; DRUG.highMulCd = 0.35; }
      // eye glow for demon
      if (kind === 'demon') ensureSelfEye(true);
      // giant fists for turbo
      if (kind === 'turbo') setSelfFists(1.9);
      // red eye glow handled in tick
      try { if (typeof sfx === 'function') sfx('pickup'); } catch (e) { }
    } else {
      DRUG.remotes.set(id, { kind: kind, phase: 'high', t: d.high, dur: d.high, crashDur: d.crash });
      // visual flags on remote
      const r = (typeof MP !== 'undefined') ? MP.remotes.get(id) : null;
      if (r) { r.drug = DRUG.remotes.get(id); if (r.tgt) r.tgt.drug = r.drug; }
    }
  }

  function ensureSelfEye(on) {
    if (!selfBody) return;
    const P = selfBody.userData && selfBody.userData.parts;
    const head = P && P.head;
    if (!head) return;
    if (on) {
      if (!DRUG.selfEye) {
        const mat = new THREE.SpriteMaterial({ color: 0xff2b55, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
        const sp = new THREE.Sprite(mat);
        sp.scale.set(0.18, 0.18, 1); sp.position.set(0, 0.05, -0.12);
        head.add(sp);
        DRUG.selfEye = sp; DRUG.selfEyeMat = mat;
      }
      if (DRUG.selfEye) DRUG.selfEye.visible = true;
    } else {
      if (DRUG.selfEye) DRUG.selfEye.visible = false;
    }
  }

  function setSelfFists(scale) {
    try {
      if (typeof fistR !== 'undefined' && fistR) fistR.scale.setScalar(scale);
      if (typeof fistL !== 'undefined' && fistL) fistL.scale.setScalar(scale);
    } catch (e) { }
  }

  /* ---------------- speedMul / jump / gravity wrappers ---------------- */
  try {
    const origSpeed = (typeof speedMul === 'function') ? speedMul : null;
    // chain: capture current (casino-wrapped) and re-wrap
    let baseSpeed = origSpeed;
    speedMul = function () {
      let m = baseSpeed ? baseSpeed() : 1;
      const dr = DRUG.self;
      if (dr && dr.phase === 'high') {
        if (dr.kind === 'turbo') m *= 2.0;
        else if (dr.kind === 'demon') m *= 1.15;
      } else if (dr && dr.phase === 'crash') {
        m *= 0.78;
      }
      return m;
    };
  } catch (e) { }
  // jump wrapper
  try {
    const origJump = (typeof doJump === 'function') ? doJump : null;
    if (origJump) {
      doJump = function () {
        if (DRUG.self && DRUG.self.phase === 'high' && DRUG.self.kind === 'moon') {
          // mega jump: boost vy after original
          origJump();
          try { player.vy = (player.vy || 0) * 1.8; } catch (e) { }
          return;
        }
        if (DRUG.self && DRUG.self.phase === 'crash') {
          // mild crash: jumping still works (only a soft hop)
          origJump();
          try { player.vy = (player.vy || 0) * 0.55; } catch (e) { }
          return;
        }
        return origJump();
      };
    }
  } catch (e) { }
  // gravity multiplier global (used if part_03 patched); also apply in stepMovement via monkey? We'll patch window and hope part_03 reads it.
  // Since GRAV is const, we instead adjust vy in frame hook before physics? Physics already ran. Instead, for moon dust low grav,
  // we reduce gravity by adding upward vy each frame in frame hook (after physics) — approximate but OK.
  // We'll handle in tick.

  /* ---------------- drug tick ---------------- */
  function drugTick(dt) {
    // self
    const ds = DRUG.self;
    if (ds) {
      ds.t -= dt;
      if (ds.phase === 'high' && ds.t <= 0) {
        // switch to crash
        ds.phase = 'crash';
        ds.t = ds.crashDur;
        // remove high modifiers visuals
        if (ds.kind === 'turbo') setSelfFists(1.0);
        if (ds.kind === 'demon') ensureSelfEye(false);
        // broadcast crash
        try { extraSend({ t: 'drug', act: 'crash', i: (MP ? MP.myId : 'local'), kind: ds.kind }); } catch (e) { }
        try { if (typeof showToast === 'function') showToast('CRASH · ' + ds.kind.toUpperCase(), false); } catch (e) { }
        try { if (typeof camShake !== 'undefined') camShake = Math.max(camShake || 0, 0.15); } catch (e) { }
      } else if (ds.phase === 'crash' && ds.t <= 0) {
        // end
        try { extraSend({ t: 'drug', act: 'end', i: (MP ? MP.myId : 'local'), kind: ds.kind }); } catch (e) { }
        DRUG.self = null;
        DRUG.highMulSpeed = 1; DRUG.highMulJump = 1; DRUG.highMulGrav = 1; DRUG.highMulCd = 1;
        setSelfFists(1.0);
        ensureSelfEye(false);
      }
    }
    // remotes
    DRUG.remotes.forEach((dr, id) => {
      dr.t -= dt;
      if (dr.phase === 'high' && dr.t <= 0) {
        dr.phase = 'crash'; dr.t = dr.crashDur;
        try { extraSend({ t: 'drug', act: 'crash', i: id, kind: dr.kind }); } catch (e) { }
      } else if (dr.phase === 'crash' && dr.t <= 0) {
        dr.phase = 'ended';
        try { extraSend({ t: 'drug', act: 'end', i: id, kind: dr.kind }); } catch (e) { }
      }
      const r = (typeof MP !== 'undefined') ? MP.remotes.get(id) : null;
      if (r) { r.drug = dr; if (r.tgt) r.tgt.drug = dr; }
    });
    // cleanup ended
    for (const [id, dr] of DRUG.remotes.entries()) {
      if (dr.phase === 'ended') DRUG.remotes.delete(id);
    }
    // low gravity for moon dust high: apply upward vy reduction (approx)
    if (ds && ds.phase === 'high' && ds.kind === 'moon') {
      try { player.vy += 6 * dt; } catch (e) { } // reduce gravity effect
    }
    // demon crash is now just a mild slowdown (speedMul 0.78 + short duration) — no pass-out, no key clearing
    // moon dust crash: gentle sideways wobble only
    if (ds && ds.phase === 'crash' && ds.kind === 'moon') {
      try { player.vx += (Math.random() - 0.5) * 2.5 * dt; player.vz += (Math.random() - 0.5) * 2.5 * dt; } catch (e) { }
    }
    // turbo crash: dizzy slow-mo already via speed; camera wobble
  }

  /* ---------------- visual tick (camera FOV, wobble, color) ---------------- */
  function visualTick(dt) {
    const ds = DRUG.self;
    // base FOV restore
    const baseFov = (typeof BASE_FOV === 'number') ? BASE_FOV : camera.fov;
    if (ds) {
      if (ds.phase === 'high') {
        if (ds.kind === 'turbo') {
          // FOV kick
          try { camera.fov = Math.min(95, baseFov + 6); camera.updateProjectionMatrix(); } catch (e) { }
        } else if (ds.kind === 'demon') {
          try { camera.fov = Math.min(90, baseFov + 4); camera.updateProjectionMatrix(); } catch (e) { }
        }
      } else if (ds.phase === 'crash') {
        // gentle wobble (much milder than before)
        try {
          camera.rotation.z = Math.sin(totalT * 6) * 0.02;
          camera.fov = Math.max(55, baseFov - 3);
          camera.updateProjectionMatrix();
        } catch (e) { }
      }
    } else {
      // restore
      try { if (Math.abs(camera.fov - baseFov) > 0.1) { camera.fov += (baseFov - camera.fov) * 0.15; camera.updateProjectionMatrix(); } } catch (e) { }
      try { camera.rotation.z *= 0.85; } catch (e) { }
    }
    // drug canvas colour filter shares the canvas filter with impact frames (part_10 CANVAS_FX) so
    // clearing it no longer wipes the invert/desat impact frame on the same frame
    try {
      const CF = window.__canvasFx;
      if (CF) {
        let f = '';
        if (ds && ds.phase === 'high' && ds.kind === 'demon') f = 'saturate(1.6) hue-rotate(-15deg)';
        else if (ds && ds.phase === 'crash') f = 'saturate(0.85) brightness(0.96)';
        if (CF.drug !== f) { CF.drug = f; CF.apply(); }
      }
    } catch (e) { }
  }

  /* ---------------- HUD timer update (only touches DOM when the label changes) ---------------- */
  let _drugHudSig = '';
  function updateDrugHud() {
    const ds = DRUG.self;
    if (!ds) {
      if (_drugHudSig !== '') { drugHud.classList.remove('show'); drugHud.innerHTML = ''; _drugHudSig = ''; }
      return;
    }
    const d = DRUG_BY_ID[ds.kind];
    const high = ds.phase === 'high';
    const cls = high ? 'dh-high' : 'dh-crash';
    const label = high ? ('HIGH · ' + d.name) : ('CRASH · ' + d.name);
    const sig = cls + '|' + label + '|' + Math.ceil(ds.t);
    if (sig === _drugHudSig) return;
    _drugHudSig = sig;
    drugHud.innerHTML = '<span class="dh-pill ' + cls + '">' + label + ' · ' + Math.ceil(ds.t) + 's</span>';
    drugHud.classList.add('show');
  }

  /* ---------------- remote visuals ---------------- */
  function updateRemoteVisuals() {
    if (typeof MP === 'undefined' || !MP.remotes) return;
    MP.remotes.forEach((r, id) => {
      const dr = r.drug || (r.tgt && r.tgt.drug);
      if (!dr) return;
      const char = r.avatar || r.char;
      if (!char) return;
      try {
        const P = char.userData && char.userData.parts;
        // eye glow
        if (dr.kind === 'demon' && dr.phase === 'high') {
          if (!char.userData._drugEye) {
            const mat = new THREE.SpriteMaterial({ color: 0xff2b55, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
            const sp = new THREE.Sprite(mat); sp.scale.set(0.18, 0.18, 1);
            if (P && P.head) { P.head.add(sp); sp.position.set(0, 0.05, -0.12); }
            else { char.add(sp); sp.position.set(0, 1.7, 0); }
            char.userData._drugEye = sp;
          }
          if (char.userData._drugEye) char.userData._drugEye.visible = true;
        } else {
          if (char.userData._drugEye) char.userData._drugEye.visible = false;
        }
        // giant fists for turbo high
        if (dr.kind === 'turbo' && dr.phase === 'high') {
          if (P) { if (P.armL) P.armL.scale.setScalar(1.6); if (P.armR) P.armR.scale.setScalar(1.6); }
        } else {
          if (P) { if (P.armL) P.armL.scale.setScalar(1); if (P.armR) P.armR.scale.setScalar(1); }
        }
        // mild crash sway only (no collapse/pass-out)
        if (dr.phase === 'crash' && (dr.kind === 'demon' || dr.kind === 'moon')) {
          char.rotation.x = 0.18;
          if (char.position) char.position.y = 0.05;
        } else {
          char.rotation.x = 0;
        }
      } catch (e) { }
    });
  }

  /* ---------------- handleExtraMsg wrapper ---------------- */
  function handleDrugMsg(d) {
    if (!d || d.t !== 'drug') return false;
    if (d.act === 'start') {
      if (d.i && d.i !== (MP ? MP.myId : null)) startDrug(d.kind, d.i);
      return true;
    }
    if (d.act === 'crash') {
      const dr = DRUG.remotes.get(d.i) || (DRUG.self && DRUG.self.kind === d.kind ? DRUG.self : null);
      if (dr) { dr.phase = 'crash'; dr.t = dr.crashDur; }
      // if self? shouldn't happen (self transitions locally)
      return true;
    }
    if (d.act === 'end') {
      if (d.i === (MP ? MP.myId : null)) {
        // already handled locally; ignore
      } else {
        DRUG.remotes.delete(d.i);
        const r = (typeof MP !== 'undefined') ? MP.remotes.get(d.i) : null;
        if (r) { r.drug = null; if (r.tgt) r.tgt.drug = null; }
      }
      return true;
    }
    return true;
  }
  function dealerHideDog(hidden) {
    try {
      // never re-show the roaming Jazzy while the SIM void room (which has its own floating Jazzy) is active
      if (!hidden) {
        const SS = window.__sim && window.__sim.S;
        if (SS && SS.phase && SS.phase !== 'off') return;
      }
      if (typeof chSetDogHidden === 'function') { chSetDogHidden(hidden); return; }
      if (typeof DOG !== 'undefined' && DOG && DOG.g) { DOG.hidden = !!hidden; DOG.g.visible = !hidden; if (DOG.shadow) DOG.shadow.visible = !hidden; }
    } catch (e) { }
  }
  function handleDealerMsg(d) {
    if (!d || d.t !== 'dealer') return false;
    if (d.act === 'spawn') {
      // if the player is staring at Jazzy right now, delay the remote swap until they look away
      const dogVis = (typeof DOG !== 'undefined' && DOG && DOG.g && !DOG.hidden);
      const tx = (typeof d.x === 'number') ? d.x : (dogVis ? DOG.x : DEALER.x);
      const tz = (typeof d.z === 'number') ? d.z : (dogVis ? DOG.z : DEALER.z);
      if (dealerIsWatched(tx, tz, 0.7)) { DEALER.pendingRemoteSpawn = d; return true; }
      dealerApplyRemoteSpawn(d);
      return true;
    }
    if (d.act === 'hide') {
      if (!dealerHide(true, false)) DEALER.pendingRemoteHide = true;
      return true;
    }
    return true;
  }

  try {
    const prev = (typeof handleExtraMsg === 'function') ? handleExtraMsg : null;
    handleExtraMsg = function (d) {
      if (handleDrugMsg(d)) return true;
      if (handleDealerMsg(d)) return true;
      return prev ? prev(d) : false;
    };
  } catch (e) { }

  /* ---------------- dealer spawn tick ---------------- */
  function dealerStageOk() {
    if (typeof playing !== 'undefined' && !playing) return false;
    // the shady dealer only shows up once you own at least one trophy
    try { const m = W.__meta && typeof W.__meta.state === 'function' ? W.__meta.state() : null; const t = (m && m.trophies) || {}; if (!(t.d4 || t.prophet || t.sim || t.jazzy || t.red)) return false; } catch (e) { return false; }
    try { const skp = W.__letters && W.__letters.skState ? W.__letters.skState().phase : 'idle'; if (skp !== 'idle' && skp !== 'done') return false; } catch (e) { }
    if (CS && (CS.inCasino || CS.inMine)) return false;
    try { if (window.__bossStage && window.__bossStage.active) return false; } catch (e) { }
    try { if (window.__d4Stage && window.__d4Stage.active) return false; } catch (e) { }
    try { if (window.__cutscene && window.__cutscene.active) return false; } catch (e) { }
    try { if (window.__jazzyBoss && window.__jazzyBoss.state && window.__jazzyBoss.state().active) return false; } catch (e) { }
    try { if (window.__sim && window.__sim.S && window.__sim.S.phase && window.__sim.S.phase !== 'off') return false; } catch (e) { }
    try {
      const R = (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.round) ? FIGHT.round : null;
      if (R && (R.st === 'live' || R.st === 'countdown')) return false;
      if (typeof MATCH !== 'undefined' && MATCH && MATCH.started) return false;
    } catch (e) { }
    return true;
  }
  function dealerPlayerInLiving() {
    try { if (typeof dogInLivingArea === 'function') return dogInLivingArea(player.x, player.z); } catch (e) { }
    return false;
  }
  /* true while the spot is inside the player's forward view cone (i.e. the player is actively looking at him) */
  function dealerIsWatched(x, z, y, maxDist) {
    try {
      if (typeof playing !== 'undefined' && !playing) return false;
      if (CS && CS.modal) return false;
      if (typeof aimDotTo !== 'function') return false;
      const dx = x - player.x, dz = z - player.z, d = Math.hypot(dx, dz);
      if (d > (maxDist || 16)) return false;
      // disambiguate vertical/horizontal: test both the model centre and eye line, take the better match
      const yy = (y == null) ? 0.85 : y;
      const dot = aimDotTo(x, yy, z);
      if (dot >= 0.42) return true;
      // targets very close to the camera are considered watched even slightly below the crosshair
      if (d < 3.2 && dot >= 0.2) return true;
      return false;
    } catch (e) { return false; }
  }
  function dealerPickSpot() {
    const ws = (typeof WORLD_SCALE !== 'undefined') ? WORLD_SCALE : 1.25;
    // clear floor spots taken from the living-room waypoint ring (avoid sofa/counter colliders)
    const cands = [[0.85 * ws, 6.0 * ws], [1.9 * ws, 4.8 * ws], [-1.1 * ws, 4.7 * ws], [-1.55 * ws, 3.7 * ws], [0.2 * ws, 4.0 * ws], [1.95 * ws, 3.65 * ws]];
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    let best = null, bs = -1e9;
    for (const c of cands) {
      const d = Math.hypot(c[0] - player.x, c[1] - player.z);
      if (d < 2.0 || d > 6.5) continue;
      if (typeof dogInLivingArea === 'function' && !dogInLivingArea(c[0], c[1])) continue;
      if (typeof hits === 'function' && hits(c[0], c[1], 0)) continue;
      const dot = ((c[0] - player.x) * fx + (c[1] - player.z) * fz) / (d || 1);
      const score = -dot * 1.4 + Math.random() * 1.6 - Math.abs(d - 3.6) * 0.15;   // prefer out of view, 3-4 m away
      if (score > bs) { bs = score; best = c; }
    }
    if (!best) {
      for (const c of cands) {
        if (typeof dogInLivingArea === 'function' && !dogInLivingArea(c[0], c[1])) continue;
        if (typeof hits === 'function' && hits(c[0], c[1], 0)) continue;
        best = c; break;
      }
    }
    return best;
  }
  function dealerSpawn(silentNet) {
    try { const m = W.__meta && typeof W.__meta.state === 'function' ? W.__meta.state() : null; const t = (m && m.trophies) || {}; if (!(t.d4 || t.prophet || t.sim || t.jazzy || t.red)) return false; } catch (e) { return false; }
    if (!DEALER.g) { try { buildDealer(); } catch (e) { } }
    dealerEnsureModel();
    let sx, sz, syaw, fromDog = false;
    const dogVis = (typeof DOG !== 'undefined' && DOG && DOG.g && !DOG.hidden);
    if (dogVis && typeof dogInLivingArea === 'function' && dogInLivingArea(DOG.x, DOG.z)) {
      // Jazzy <-> dealer replacement only happens while the player is NOT looking at him
      if (dealerIsWatched(DOG.x, DOG.z, 0.7)) return false;
      sx = DOG.x; sz = DOG.z; syaw = DOG.yaw; fromDog = true;
    } else {
      const c = dealerPickSpot();
      if (!c) return false;
      if (dealerIsWatched(c[0], c[1], 0.85)) return false;
      sx = c[0]; sz = c[1];
      const dx = player.x - sx, dz = player.z - sz;
      syaw = (Math.abs(dx) + Math.abs(dz) > 0.01) ? Math.atan2(-dx, -dz) : 0;
    }
    DEALER.x = sx; DEALER.z = sz; DEALER.yaw = syaw; DEALER.fromDog = fromDog;
    DEALER.visible = true; DEALER.spawnT = 0; DEALER.activeT = 0; DEALER.activeDur = 58;
    if (DEALER.g) { DEALER.g.position.set(DEALER.x, 0, DEALER.z); DEALER.g.rotation.y = DEALER.yaw; DEALER.g.scale.setScalar(0.35); DEALER.g.visible = true; }
    dealerHideDog(true);
    try { if (typeof sfx === 'function') sfx('door', 0.45); } catch (e) { }
    if (!silentNet) { try { extraSend({ t: 'dealer', act: 'spawn', x: DEALER.x, z: DEALER.z, yaw: DEALER.yaw }); } catch (e) { } }
    return true;
  }
  function dealerHide(silentNet, forced) {
    if (!DEALER.visible) return false;
    if (!forced && dealerIsWatched(DEALER.x, DEALER.z, 0.85)) return false;   // wait until the player looks away before swapping back into Jazzy
    DEALER.visible = false; DEALER.activeT = 0;
    if (DEALER.g) DEALER.g.visible = false;
    try {
      if (typeof DOG !== 'undefined' && DOG) {
        const canStand = (typeof dogCanStand === 'function') ? dogCanStand(DEALER.x, DEALER.z) : true;
        if (canStand) { DOG.x = DEALER.x; DOG.z = DEALER.z; DOG.yaw = DEALER.yaw; }
      }
    } catch (e) { }
    dealerHideDog(false);
    DEALER.spawnCd = 35 + Math.random() * 30;
    if (!silentNet) { try { extraSend({ t: 'dealer', act: 'hide' }); } catch (e) { } }
    return true;
  }
  function dealerApplyRemoteSpawn(d) {
    if (!DEALER.g) { try { buildDealer(); } catch (e) { } }
    dealerEnsureModel();
    DEALER.visible = true;
    if (typeof d.x === 'number') DEALER.x = d.x;
    if (typeof d.z === 'number') DEALER.z = d.z;
    if (typeof d.yaw === 'number') DEALER.yaw = d.yaw;
    if (DEALER.g) { DEALER.g.position.set(DEALER.x, 0, DEALER.z); DEALER.g.rotation.y = DEALER.yaw; DEALER.g.scale.setScalar(1); DEALER.g.visible = true; }
    DEALER.spawnT = 1; DEALER.activeT = 0; DEALER.t = 0;
    dealerHideDog(true);
  }
  function dealerVisualTick(dt) {
    if (DEALER.redMat) DEALER.redMat.opacity = 0.32 + 0.22 * (0.5 + 0.5 * Math.sin(DEALER.t * 4.2));
    if (DEALER.spawnT < 1) { DEALER.spawnT = Math.min(1, DEALER.spawnT + dt / 0.35); const e = 1 - Math.pow(1 - DEALER.spawnT, 3); if (DEALER.g) DEALER.g.scale.setScalar(0.35 + 0.65 * e); }
    const dx = player.x - DEALER.x, dz = player.z - DEALER.z;
    if (DEALER.visible && Math.hypot(dx, dz) < 7) {
      const want = Math.atan2(-dx, -dz);
      let dd = want - DEALER.yaw; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
      DEALER.yaw += dd * (1 - Math.exp(-dt * 4));
      if (DEALER.g) DEALER.g.rotation.y = DEALER.yaw;
    }
    if (DEALER.visible && DEALER.npc) { try { if (typeof chJazzyNpcTick === 'function') chJazzyNpcTick(DEALER.npc, DEALER.t); } catch (e) { } }
  }
  function dealerTick(dt) {
    DEALER.t += dt;
    dealerEnsureModel();
    const ok = dealerStageOk();
    const inLiving = dealerPlayerInLiving();
    const modalOpen = !!(CS && CS.modal);
    if (DEALER.visible) {
      if (!ok || !inLiving) { dealerHide(false, true); return; }
      if (!modalOpen) DEALER.activeT += dt;      // shop time freezes the visit timer
      dealerVisualTick(dt);
      if (!modalOpen && DEALER.activeT >= DEALER.activeDur) {
        // normal visit end: swap back into Jazzy only once the player isn't watching the dealer
        if (!dealerIsWatched(DEALER.x, DEALER.z, 0.85)) dealerHide(false, false);
      }
    } else {
      if (ok && inLiving && !modalOpen) {
        if (DEALER.spawnCd > 5e8) DEALER.spawnCd = 10;
        DEALER.spawnCd -= dt;
        if (DEALER.spawnCd <= 0) { if (!dealerSpawn()) DEALER.spawnCd = 0.2; }
      } else {
        dealerHideDog(false);
        if (DEALER.spawnCd > 5e8) DEALER.spawnCd = 6;
      }
    }
  }

  /* ---------------- doUse / prompt wrappers ----------------
     The dealer is a registered focus target in part_03's unified registry (prompt + E agree). This wrapper only
     consumes E when the focused target IS the dealer, so a nearby/dealer-behind cannot steal E from other targets. */
  try {
    if (W.__interact && typeof W.__interact.add === 'function') W.__interact.add({
      id: 'dealer', owner: 'dealer',
      pos: () => (DEALER.visible ? [[DEALER.x, 0.9, DEALER.z]] : null),
      reach: 2.6, dot: 0.72,
      can: () => DEALER.visible && playing && !dealerBlockedByUi() && !(typeof propCarrying === 'function' && propCarrying()),
      prompt: () => dealerPrompt(),
      use: () => interactDealer()
    });
  } catch (e) { }
  try {
    const origUse = doUse;
    doUse = function () {
      try { if (W.__interact && typeof W.__interact.refresh === 'function') W.__interact.refresh(); } catch (e) { }
      const fid = (W.__interact && typeof W.__interact.id === 'function') ? W.__interact.id() : '';
      if (fid === 'dealer' && interactDealer()) return true;
      return origUse.apply(this, arguments);
    };
  } catch (e) { }

  /* ---------------- frame hook ---------------- */
  frameHooks.push(function (dt) {
    // deferred remote swaps while the player is looking at Jazzy / the dealer
    if (DEALER.pendingRemoteHide) {
      if (!DEALER.visible) DEALER.pendingRemoteHide = false;
      else if (!dealerIsWatched(DEALER.x, DEALER.z, 0.85)) { if (dealerHide(true, false)) DEALER.pendingRemoteHide = false; }
    }
    if (DEALER.pendingRemoteSpawn) {
      const pd = DEALER.pendingRemoteSpawn;
      const tx = (typeof pd.x === 'number') ? pd.x : DEALER.x, tz = (typeof pd.z === 'number') ? pd.z : DEALER.z;
      if (!dealerIsWatched(tx, tz, 0.7)) { DEALER.pendingRemoteSpawn = null; dealerApplyRemoteSpawn(pd); }
    }
    // dealer spawn (host or solo); clients only animate the synced NPC
    const net = (typeof mpNetActive === 'function') ? mpNetActive() : false;
    const isHost = (typeof MP !== 'undefined') ? MP.isHost : true;
    DEALER.t += dt;
    if (!net || isHost) dealerTick(dt);
    else if (DEALER.visible) { dealerEnsureModel(); dealerVisualTick(dt); }
    // drug tick
    drugTick(dt);
    // visuals
    visualTick(dt);
    updateDrugHud();
    renderStash();
    updateRemoteVisuals();
    // dealer prompt is produced by the unified focus registry in part_03 (no separate DOM writer -> no stale/flicker)
    // eye glow pulse for self demon high
    if (DRUG.self && DRUG.self.phase === 'high' && DRUG.self.kind === 'demon' && DRUG.selfEye) {
      const k = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(totalT * 8));
      if (DRUG.selfEyeMat) DRUG.selfEyeMat.opacity = k;
      DRUG.selfEye.scale.setScalar(0.16 + 0.06 * Math.sin(totalT * 6));
    }
  });

  /* ---------------- stash hotkeys (4-7 follow acquisition order; depleted items shift up) ---------------- */
  try {
    W.addEventListener('keydown', (e) => {
      if (typeof W.__uiTyping === 'function' && W.__uiTyping(e)) return;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      let idx = -1;
      if (e.code === 'Digit4' || e.code === 'Numpad4') idx = 0;
      else if (e.code === 'Digit5' || e.code === 'Numpad5') idx = 1;
      else if (e.code === 'Digit6' || e.code === 'Numpad6') idx = 2;
      else if (e.code === 'Digit7' || e.code === 'Numpad7') idx = 3;
      else return;
      if (typeof playing !== 'undefined' && !playing) return;
      if (CS && CS.modal) return;
      try { if (W.__sim && W.__sim.S && W.__sim.S.phase && W.__sim.S.phase !== 'off' && W.__sim.S.locked) return; } catch (er) { }
      const slots = ownedSlots();
      if (idx >= slots.length) return;
      e.preventDefault(); e.stopPropagation();
      useItem(slots[idx]);
    }, true);
  } catch (e) { }

  /* ---------------- build at boot ---------------- */
  try { buildDealer(); } catch (e) { console.warn('[dealer] build failed', e); }
  // hide initially
  if (DEALER.g) DEALER.g.visible = false;
  // pick up any red drinks collected before this module finished loading (normally zero)
  try { if (W.__pendingRedDrinks) { const pn = Math.max(0, W.__pendingRedDrinks | 0); W.__pendingRedDrinks = 0; if (pn > 0) addRedDrink(pn); } } catch (e) { }
  // adopt any server/local red-drink count loaded into M.drugs before this module ran
  try { const mc = Math.max(0, Math.round(+(M && M.drugs && M.drugs.redDrink) || 0)); if (mc > RED_DRINK.count) { RED_DRINK.count = mc; noteAcquired('redDrink', 0); } } catch (e) { }
  try { renderStash(true); } catch (e) { }

  /* unified consumables API (red drink pickup in part_14 + tests/admin): cooldown + counts */
  W.__consumables = {
    addRedDrink, useRedDrink, redDrinkCount,
    drugCount, useDrug, useItem, itemCount, ownedSlots,
    order: () => ownedSlots(),
    slots: () => ownedSlots().map((id, i) => ({ id: id, key: HOTBAR_KEYS[i], count: itemCount(id) })),
    cooldownRemaining: (kind) => cdRemain(kind),
    cooldownMax: CONSUMABLE_CD,
    resetCooldowns: () => { CD.drugUntil = 0; CD.drinkUntil = 0; renderStash(true); },
    setRedDrinkCount: (n) => { const prev = RED_DRINK.count; RED_DRINK.count = Math.max(0, Math.min(99, n | 0)); syncRedToDrugs(); if (prev <= 0 && RED_DRINK.count > 0) noteAcquired('redDrink', prev); if (RED_DRINK.count <= 0) noteDepleted('redDrink'); try { if (CS && typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { } renderStash(true); return RED_DRINK.count; },
    state: () => ({ redDrink: redDrinkCount(), drugCd: +cdRemain('drug').toFixed(2), drinkCd: +cdRemain('drink').toFixed(2), counts: Object.assign({ redDrink: redDrinkCount() }, DRUGS.reduce((o, d) => { o[d.id] = drugCount(d.id); return o; }, {})), order: ownedSlots(), slots: ownedSlots().map((id, i) => ({ id: id, key: HOTBAR_KEYS[i], count: itemCount(id) })) })
  };

  /* ---------------- prewarm task ---------------- */
  try {
    if (!W.__prewarm) W.__prewarm = [];
    W.__prewarm.push({
      lazy: true, lazyPrio: 9,
      run: async () => { try { if (typeof chWaitForDog === 'function') await chWaitForDog(4000); } catch (e) { } try { buildDealer(); dealerEnsureModel(); } catch (e) { } },
      show: () => { if (DEALER.g) { DEALER.g.visible = true; } },
      hide: () => { if (DEALER.g) { DEALER.g.visible = false; } }
    });
  } catch (e) { }

  /* ---------------- exports ---------------- */
  W.__dealer = {
    DEALER, DRUG, DRUGS, startDrug, buyDrug, useDrug, drugCount, renderStash, openDealerModal, dealerNear,
    isWatched: dealerIsWatched, useNear: () => { const s = ownedSlots(); return s.length ? useItem(s[0]) : useDrug(DRUGS[0].id); },
    spawn: () => dealerSpawn(), hide: (forced) => dealerHide(false, !!forced)
  };
})();
